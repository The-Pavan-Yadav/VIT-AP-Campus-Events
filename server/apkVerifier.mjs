import crypto from 'node:crypto';
import zlib from 'node:zlib';

const MAX_APK_BYTES = 120 * 1024 * 1024; // 120 MB safety cap
const MAX_MANIFEST_BYTES = 10 * 1024 * 1024; // 10 MB decompressed manifest cap
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 25_000;

const ZIP_EOCD_SIG = 0x06054b50;
const ZIP_CD_SIG = 0x02014b50;
const ZIP_LH_SIG = 0x04034b50;

const RES_XML_TYPE = 0x0003;
const RES_STRING_POOL_TYPE = 0x0001;
const RES_XML_RESOURCE_MAP_TYPE = 0x0180;
const RES_XML_START_ELEMENT_TYPE = 0x0102;

const ATTR_RES_ID_VERSION_CODE = 0x0101021b;
const ATTR_RES_ID_VERSION_NAME = 0x0101021c;
const ATTR_RES_ID_VERSION_CODE_MAJOR = 0x01010617;

const DATA_TYPE_STRING = 0x03;
const DATA_TYPE_INT_DEC = 0x10;
const DATA_TYPE_INT_HEX = 0x11;

function createVerifierError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export function formatApkFileSize(bytes) {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe >= 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(safe / 1024))} KB`;
}

function isDisallowedHostname(hostname) {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '::1' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80:')
  ) {
    return true;
  }

  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

export function assertSafePublicApkUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw createVerifierError(400, 'Enter a valid APK download link.');
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > 2048 || /\s/.test(trimmed)) {
    throw createVerifierError(400, 'APK download link contains invalid characters or is too long.');
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw createVerifierError(400, 'APK download link must be a valid HTTPS URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw createVerifierError(400, 'APK download link must use HTTPS.');
  }
  if (parsed.username || parsed.password) {
    throw createVerifierError(400, 'APK download link must not embed credentials.');
  }
  if (!parsed.hostname.includes('.') || isDisallowedHostname(parsed.hostname)) {
    throw createVerifierError(400, 'APK download link must point to a public host.');
  }

  return parsed.toString();
}

function findZipEndOfCentralDirectory(buf) {
  if (buf.length < 22) return -1;
  const minOffset = Math.max(0, buf.length - 65_557);
  for (let i = buf.length - 22; i >= minOffset; i -= 1) {
    if (buf.readUInt32LE(i) === ZIP_EOCD_SIG) {
      return i;
    }
  }
  return -1;
}

export function extractAndroidManifestFromApkBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) {
    throw createVerifierError(400, 'Downloaded file is not a valid APK archive.');
  }

  const eocdOffset = findZipEndOfCentralDirectory(buf);
  if (eocdOffset === -1) {
    throw createVerifierError(400, 'Downloaded file is not a valid ZIP/APK package.');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const centralDirSize = buf.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buf.readUInt32LE(eocdOffset + 16);

  if (
    centralDirOffset >= buf.length ||
    centralDirOffset + centralDirSize > eocdOffset + 22
  ) {
    throw createVerifierError(400, 'APK archive directory structure is corrupted.');
  }

  let pos = centralDirOffset;
  for (let i = 0; i < totalEntries && pos + 46 <= buf.length; i += 1) {
    if (buf.readUInt32LE(pos) !== ZIP_CD_SIG) break;

    const method = buf.readUInt16LE(pos + 10);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const uncompressedSize = buf.readUInt32LE(pos + 24);
    const fileNameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);

    const nameEnd = pos + 46 + fileNameLen;
    if (nameEnd > buf.length) break;
    const entryName = buf.subarray(pos + 46, nameEnd).toString('utf8');

    if (entryName === 'AndroidManifest.xml') {
      if (localHeaderOffset + 30 > buf.length) {
        throw createVerifierError(400, 'APK AndroidManifest.xml entry header is truncated.');
      }
      if (buf.readUInt32LE(localHeaderOffset) !== ZIP_LH_SIG) {
        throw createVerifierError(400, 'APK AndroidManifest.xml local file header is invalid.');
      }
      if (compressedSize > MAX_MANIFEST_BYTES || uncompressedSize > MAX_MANIFEST_BYTES) {
        throw createVerifierError(400, 'APK AndroidManifest.xml exceeds size limit.');
      }

      const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
      const dataEnd = dataStart + compressedSize;
      if (dataEnd > buf.length) {
        throw createVerifierError(400, 'APK AndroidManifest.xml payload is incomplete.');
      }

      const slice = buf.subarray(dataStart, dataEnd);
      if (method === 0) {
        return slice;
      }
      if (method === 8) {
        try {
          return zlib.inflateRawSync(slice);
        } catch {
          throw createVerifierError(400, 'Failed to decompress APK AndroidManifest.xml.');
        }
      }
      throw createVerifierError(400, `Unsupported APK manifest compression method (${method}).`);
    }

    pos += 46 + fileNameLen + extraLen + commentLen;
  }

  throw createVerifierError(400, 'AndroidManifest.xml was not found inside the downloaded APK.');
}

function readUtf8Length(buf, offset) {
  const first = buf[offset];
  if ((first & 0x80) !== 0) {
    const second = buf[offset + 1];
    return {
      value: ((first & 0x7f) << 8) | second,
      bytesRead: 2,
    };
  }
  return { value: first, bytesRead: 1 };
}

function readUtf16Length(buf, offset) {
  const first = buf.readUInt16LE(offset);
  if ((first & 0x8000) !== 0) {
    const second = buf.readUInt16LE(offset + 2);
    return {
      value: ((first & 0x7fff) << 16) | second,
      bytesRead: 4,
    };
  }
  return { value: first, bytesRead: 2 };
}

function parseStringPool(buf, chunkStart, chunkHeaderSize, chunkSize) {
  const stringCount = buf.readUInt32LE(chunkStart + 8);
  const flags = buf.readUInt32LE(chunkStart + 16);
  const stringsStart = chunkStart + buf.readUInt32LE(chunkStart + 20);
  const isUtf8 = (flags & 0x100) !== 0;
  const chunkEnd = Math.min(buf.length, chunkStart + chunkSize);

  const offsetsTableStart = chunkStart + chunkHeaderSize;
  const strings = new Array(stringCount);

  for (let i = 0; i < stringCount; i += 1) {
    const offsetEntry = offsetsTableStart + i * 4;
    if (offsetEntry + 4 > chunkEnd) {
      strings[i] = '';
      continue;
    }
    let strPos = stringsStart + buf.readUInt32LE(offsetEntry);
    if (strPos >= chunkEnd) {
      strings[i] = '';
      continue;
    }

    if (isUtf8) {
      const charLen = readUtf8Length(buf, strPos);
      strPos += charLen.bytesRead;
      if (strPos >= chunkEnd) {
        strings[i] = '';
        continue;
      }
      const byteLen = readUtf8Length(buf, strPos);
      strPos += byteLen.bytesRead;
      const end = Math.min(chunkEnd, strPos + byteLen.value);
      strings[i] = buf.subarray(strPos, end).toString('utf8');
    } else {
      const charLen = readUtf16Length(buf, strPos);
      strPos += charLen.bytesRead;
      const end = Math.min(chunkEnd, strPos + charLen.value * 2);
      strings[i] = buf.subarray(strPos, end).toString('utf16le');
    }
  }

  return strings;
}

/**
 * Parses compiled Android Binary XML (`AndroidManifest.xml` AXML) in pure Node.js
 * and extracts `android:versionCode` and `android:versionName` from `<manifest>`.
 */
export function parseAndroidManifestBinary(axmlBuf) {
  if (!Buffer.isBuffer(axmlBuf) || axmlBuf.length < 16) {
    throw createVerifierError(400, 'Invalid binary AndroidManifest.xml inside APK.');
  }

  const rootType = axmlBuf.readUInt16LE(0);
  const rootHeaderSize = axmlBuf.readUInt16LE(2);
  if (rootType !== RES_XML_TYPE || rootHeaderSize < 8) {
    throw createVerifierError(400, 'APK contains an invalid compiled AndroidManifest.xml header.');
  }

  let strings = [];
  let resourceMap = [];
  let offset = rootHeaderSize;

  while (offset + 8 <= axmlBuf.length) {
    const chunkType = axmlBuf.readUInt16LE(offset);
    const chunkHeaderSize = axmlBuf.readUInt16LE(offset + 2);
    const chunkSize = axmlBuf.readUInt32LE(offset + 4);
    if (chunkSize < 8 || offset + chunkSize > axmlBuf.length) break;

    if (chunkType === RES_STRING_POOL_TYPE) {
      strings = parseStringPool(axmlBuf, offset, chunkHeaderSize, chunkSize);
    } else if (chunkType === RES_XML_RESOURCE_MAP_TYPE) {
      const count = Math.floor((chunkSize - chunkHeaderSize) / 4);
      resourceMap = new Array(count);
      for (let i = 0; i < count; i += 1) {
        resourceMap[i] = axmlBuf.readUInt32LE(offset + chunkHeaderSize + i * 4);
      }
    } else if (chunkType === RES_XML_START_ELEMENT_TYPE && offset + chunkHeaderSize + 20 <= axmlBuf.length) {
      const extOffset = offset + chunkHeaderSize;
      const nameIdx = axmlBuf.readInt32LE(extOffset + 4);
      const tagName = nameIdx >= 0 && nameIdx < strings.length ? strings[nameIdx] : '';

      if (tagName === 'manifest') {
        const attributeStart = axmlBuf.readUInt16LE(extOffset + 8);
        const attributeSize = axmlBuf.readUInt16LE(extOffset + 10);
        const attributeCount = axmlBuf.readUInt16LE(extOffset + 12);

        let versionCode = null;
        let versionCodeMajor = 0;
        let versionName = '';

        const attrArrayStart = extOffset + attributeStart;
        for (let i = 0; i < attributeCount; i += 1) {
          const aOff = attrArrayStart + i * attributeSize;
          if (aOff + 20 > offset + chunkSize) break;

          const attrNameIdx = axmlBuf.readInt32LE(aOff + 4);
          const rawValueIdx = axmlBuf.readInt32LE(aOff + 8);
          const dataType = axmlBuf.readUInt8(aOff + 15);
          const dataVal = axmlBuf.readInt32LE(aOff + 16);

          const resId =
            attrNameIdx >= 0 && attrNameIdx < resourceMap.length ? resourceMap[attrNameIdx] : 0;
          const attrName =
            attrNameIdx >= 0 && attrNameIdx < strings.length ? strings[attrNameIdx] : '';

          if (resId === ATTR_RES_ID_VERSION_CODE || attrName === 'versionCode') {
            if (dataType === DATA_TYPE_INT_DEC || dataType === DATA_TYPE_INT_HEX) {
              versionCode = dataVal;
            } else if (dataType === DATA_TYPE_STRING) {
              const sIdx = rawValueIdx >= 0 ? rawValueIdx : dataVal;
              const parsed = Number.parseInt(strings[sIdx] ?? '', 10);
              if (Number.isInteger(parsed)) versionCode = parsed;
            }
          } else if (resId === ATTR_RES_ID_VERSION_CODE_MAJOR || attrName === 'versionCodeMajor') {
            if (dataType === DATA_TYPE_INT_DEC || dataType === DATA_TYPE_INT_HEX) {
              versionCodeMajor = dataVal;
            }
          } else if (resId === ATTR_RES_ID_VERSION_NAME || attrName === 'versionName') {
            const sIdx = rawValueIdx >= 0 ? rawValueIdx : dataVal;
            if (sIdx >= 0 && sIdx < strings.length) {
              versionName = String(strings[sIdx] ?? '').trim();
            } else if (dataType === DATA_TYPE_INT_DEC) {
              versionName = String(dataVal);
            }
          }
        }

        if (versionCode !== null && versionCodeMajor > 0) {
          const combined = Number((BigInt(versionCodeMajor) << 32n) | BigInt(versionCode >>> 0));
          if (Number.isSafeInteger(combined)) {
            versionCode = combined;
          }
        }

        if (!Number.isInteger(versionCode) || versionCode < 1 || !versionName) {
          throw createVerifierError(
            400,
            'Could not extract valid versionCode and versionName from APK AndroidManifest.xml.',
          );
        }

        return { versionCode, versionName };
      }
    }

    offset += chunkSize;
  }

  throw createVerifierError(
    400,
    '<manifest> version metadata could not be verified from the APK binary.',
  );
}

async function fetchApkFollowingSafeRedirects(initialUrl, { fetchImpl = fetch, timeoutMs = FETCH_TIMEOUT_MS } = {}) {
  let currentUrl = assertSafePublicApkUrl(initialUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'VIT-AP-Campus-Events-Release-Verifier/1.0',
        },
      });
    } catch (err) {
      if (err?.name === 'AbortError') {
        throw createVerifierError(504, 'Timed out while downloading the APK for verification.');
      }
      throw createVerifierError(
        502,
        `Failed to fetch APK from download URL: ${err instanceof Error ? err.message : 'network error'}`,
      );
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers?.get?.('location');
      if (!location) {
        throw createVerifierError(400, 'APK download link returned an incomplete redirect.');
      }
      const nextResolved = new URL(location, currentUrl).toString();
      currentUrl = assertSafePublicApkUrl(nextResolved);
      continue;
    }

    return response;
  }

  throw createVerifierError(400, 'APK download link exceeded maximum redirect hops.');
}

async function readApkBufferAndHash(response) {
  if (!response.ok) {
    throw createVerifierError(
      400,
      `APK download URL returned HTTP ${response.status}. Ensure the file is publicly downloadable.`,
    );
  }

  const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw createVerifierError(
      400,
      'Download URL returned a web page instead of an APK file. Provide the direct .apk file URL.',
    );
  }

  const contentLengthHeader = response.headers?.get?.('content-length');
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_APK_BYTES) {
      throw createVerifierError(400, 'APK exceeds maximum verifiable size limit (120 MB).');
    }
  }

  const hash = crypto.createHash('sha256');
  const chunks = [];
  let totalBytes = 0;

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_APK_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw createVerifierError(400, 'APK exceeds maximum verifiable size limit (120 MB).');
      }
      const bufChunk = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
      hash.update(bufChunk);
      chunks.push(bufChunk);
    }
  } else {
    const ab = await response.arrayBuffer();
    totalBytes = ab.byteLength;
    if (totalBytes > MAX_APK_BYTES) {
      throw createVerifierError(400, 'APK exceeds maximum verifiable size limit (120 MB).');
    }
    const bufChunk = Buffer.from(ab);
    hash.update(bufChunk);
    chunks.push(bufChunk);
  }

  if (totalBytes < 100) {
    throw createVerifierError(400, 'Downloaded file is too small to be a valid Android APK.');
  }

  return {
    buffer: Buffer.concat(chunks, totalBytes),
    fileSizeBytes: totalBytes,
    sha256Checksum: hash.digest('hex'),
  };
}

/**
 * Fetches the APK from a verified public HTTPS URL, computes SHA-256 & exact byte size,
 * extracts `AndroidManifest.xml`, and parses real `versionCode` + `versionName`.
 */
export async function verifyAndExtractApkMetadata(
  downloadUrl,
  { fetchImpl = fetch, timeoutMs = FETCH_TIMEOUT_MS } = {},
) {
  const response = await fetchApkFollowingSafeRedirects(downloadUrl, { fetchImpl, timeoutMs });
  const { buffer, fileSizeBytes, sha256Checksum } = await readApkBufferAndHash(response);
  const manifestBytes = extractAndroidManifestFromApkBuffer(buffer);
  const { versionCode, versionName } = parseAndroidManifestBinary(manifestBytes);

  return {
    versionName,
    versionCode,
    fileSizeBytes,
    fileSize: formatApkFileSize(fileSizeBytes),
    sha256Checksum,
  };
}
