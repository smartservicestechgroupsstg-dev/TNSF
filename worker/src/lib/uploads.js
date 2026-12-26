import crypto from 'node:crypto';
import { currentEnv } from '../context.js';

const videoExtensions = new Map([
  ['video/mp4', '.mp4'], ['video/webm', '.webm'], ['video/ogg', '.ogv'],
]);

const contentExtensions = new Map([
  ['application/pdf', '.pdf'],
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['application/msword', '.doc'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
  ['text/plain', '.txt'],
]);

const VIDEO_MAX_BYTES = 25 * 1024 * 1024;
const CONTENT_MAX_BYTES = 15 * 1024 * 1024;

// Mirrors multer's MulterError surface that server.js relies on.
export class UploadError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'UploadError';
    this.code = code;
  }
}

export class StorageUnavailableError extends Error {
  constructor(message = 'File storage is not configured yet. Uploads are temporarily unavailable.') {
    super(message);
    this.name = 'StorageUnavailableError';
    this.status = 503;
    this.expose = true;
  }
}

function bucketOrThrow() {
  const bucket = currentEnv()?.UPLOADS;
  if (!bucket || typeof bucket.put !== 'function') throw new StorageUnavailableError();
  return bucket;
}

async function parseMultipart(req) {
  let form;
  try {
    form = await req._request.formData();
  } catch {
    throw new UploadError('LIMIT_UNEXPECTED_FILE', 'Malformed multipart form data');
  }
  const fields = {};
  const files = [];
  for (const [name, value] of form.entries()) {
    if (typeof value === 'string') {
      if (Object.prototype.hasOwnProperty.call(fields, name)) {
        fields[name] = Array.isArray(fields[name]) ? [...fields[name], value] : [fields[name], value];
      } else {
        fields[name] = value;
      }
    } else {
      files.push({
        fieldname: name,
        originalname: value.name || '',
        mimetype: value.type || '',
        size: value.size || 0,
        _file: value,
      });
    }
  }
  req.body = fields;
  return files;
}

async function materialize(raw, extensions, maxBytes) {
  if (!extensions.has(raw.mimetype)) throw new UploadError('UNSUPPORTED_TYPE', 'Unsupported file type');
  if (raw.size > maxBytes) throw new UploadError('LIMIT_FILE_SIZE', 'File too large');
  const bucket = bucketOrThrow();
  const buffer = new Uint8Array(await raw._file.arrayBuffer());
  if (buffer.byteLength > maxBytes) throw new UploadError('LIMIT_FILE_SIZE', 'File too large');
  return {
    fieldname: raw.fieldname,
    filename: crypto.randomUUID() + extensions.get(raw.mimetype),
    originalname: raw.originalname,
    mimetype: raw.mimetype,
    size: buffer.byteLength,
    buffer,
    persisted: false,
    bucket,
  };
}

// Replacement for multer `upload.single('videoFile')` writing to R2 instead of local disk.
export function createVideoUpload() {
  return {
    single(fieldName) {
      return async function videoUploadMiddleware(req, res, next) {
        if (!req.isMultipart) return next();
        try {
          const files = await parseMultipart(req);
          const matching = files.filter((file) => file.fieldname === fieldName);
          if (files.length !== matching.length) throw new UploadError('LIMIT_UNEXPECTED_FILE', 'Unexpected field');
          if (matching.length > 1) throw new UploadError('LIMIT_UNEXPECTED_FILE', 'Too many files');
          const raw = matching[0];
          if (!raw || !raw.originalname) return next();
          req.file = await materialize(raw, videoExtensions, VIDEO_MAX_BYTES);
          req.file.fieldname = fieldName;
          return next();
        } catch (err) {
          return next(err);
        }
      };
    },
  };
}

// Replacement for multer `contentUpload.fields([{ name: 'coverImage' }, { name: 'attachment' }])`.
export function createContentUploadFields() {
  return async function contentUploadFieldsMiddleware(req, res, next) {
    if (!req.isMultipart) return next();
    try {
      const files = await parseMultipart(req);
      const grouped = { coverImage: [], attachment: [] };
      if (files.length > 2) throw new UploadError('LIMIT_FILE_COUNT', 'Too many files');
      for (const raw of files) {
        if (!Object.prototype.hasOwnProperty.call(grouped, raw.fieldname)) {
          throw new UploadError('LIMIT_UNEXPECTED_FILE', 'Unexpected field');
        }
        if (grouped[raw.fieldname].length >= 1) throw new UploadError('LIMIT_UNEXPECTED_FILE', 'Too many files');
        if (!raw.originalname) continue;
        grouped[raw.fieldname].push(await materialize(raw, contentExtensions, CONTENT_MAX_BYTES));
      }
      const out = {};
      if (grouped.coverImage.length) out.coverImage = grouped.coverImage;
      if (grouped.attachment.length) out.attachment = grouped.attachment;
      req.files = out;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export function uploadedFiles(req) {
  return req.files ? Object.values(req.files).flat() : [];
}

// Moves request-staged uploads into R2 and returns field -> public URL map.
export async function persistUploads(req) {
  const stored = {};
  try {
    for (const [field, list] of Object.entries(req.files || {})) {
      const file = list[0];
      if (!file || file.persisted) continue;
      await file.bucket.put(file.filename, file.buffer, {
        httpMetadata: { contentType: file.mimetype },
      });
      file.persisted = true;
      file.buffer = null;
      stored[field] = `/uploads/${file.filename}`;
    }
    return stored;
  } catch (err) {
    await deleteUploads(Object.values(stored));
    throw err;
  }
}

// Nothing temp is left on disk for multipart requests in Workers; just drop the buffers.
export async function cleanupIncomingUploads(req) {
  for (const file of uploadedFiles(req)) {
    file.buffer = null;
  }
}

async function deleteUploads(urls) {
  const bucket = currentEnv()?.UPLOADS;
  if (!bucket || typeof bucket.delete !== 'function') return;
  for (const url of urls) {
    if (typeof url === 'string' && url.startsWith('/uploads/')) {
      const name = url.slice('/uploads/'.length).split('/').pop();
      if (name) await bucket.delete(name).catch(() => {});
    }
  }
}

export async function cleanupStoredUploads(urls) {
  await deleteUploads(urls);
}

export async function putUpload(file) {
  await file.bucket.put(file.filename, file.buffer, {
    httpMetadata: { contentType: file.mimetype },
  });
  file.persisted = true;
  file.buffer = null;
}

export async function deleteUpload(filename) {
  const bucket = currentEnv()?.UPLOADS;
  if (!bucket || typeof bucket.delete !== 'function') return;
  await bucket.delete(filename).catch(() => {});
}
