/**
 * 最小 ZIP 读取器：只依赖 Node 的 zlib。
 *
 * GitHub codeload 的仓库归档是普通的 ZIP（中央目录 + store/deflate 条目），
 * 这里读取中央目录，按需解压。ZIP64 与加密条目会给出明确错误。
 */

import { crc32, inflateRawSync } from 'node:zlib'

export class ZipError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message)
    this.name = 'ZipError'
    this.code = code
  }
}

const EOCD_SIGNATURE = 0x06054b50
const CENTRAL_SIGNATURE = 0x02014b50
const LOCAL_SIGNATURE = 0x04034b50

/**
 * 读取 ZIP 中央目录。
 *
 * @param {Buffer} buffer
 * @returns {{ name: string, method: number, flags: number, crc32: number, compressedSize: number, uncompressedSize: number, localOffset: number, isDirectory: boolean, isSymlink: boolean }[]}
 */
export function readZipDirectory(buffer) {
  if (!Buffer.isBuffer(buffer)) throw new ZipError('bad-zip', '归档不是 Buffer')
  if (buffer.length < 22) throw new ZipError('bad-zip', '归档过短，不是 ZIP')

  let eocd = -1
  const lowerBound = Math.max(0, buffer.length - 22 - 0xffff)
  for (let i = buffer.length - 22; i >= lowerBound; i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new ZipError('bad-zip', '找不到 ZIP 中央目录结尾')

  const total = buffer.readUInt16LE(eocd + 10)
  const directorySize = buffer.readUInt32LE(eocd + 12)
  const directoryOffset = buffer.readUInt32LE(eocd + 16)

  if (total === 0xffff || directoryOffset === 0xffffffff || directorySize === 0xffffffff) {
    throw new ZipError('zip64-unsupported', '暂不支持 ZIP64 归档')
  }
  if (directoryOffset + directorySize > buffer.length) {
    throw new ZipError('bad-zip', 'ZIP 中央目录越界')
  }

  const entries = []
  let offset = directoryOffset
  for (let index = 0; index < total; index++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== CENTRAL_SIGNATURE) {
      throw new ZipError('bad-zip', 'ZIP 中央目录损坏')
    }
    const flags = buffer.readUInt16LE(offset + 8)
    const method = buffer.readUInt16LE(offset + 10)
    const crc = buffer.readUInt32LE(offset + 16)
    const compressedSize = buffer.readUInt32LE(offset + 20)
    const uncompressedSize = buffer.readUInt32LE(offset + 24)
    const nameLength = buffer.readUInt16LE(offset + 28)
    const extraLength = buffer.readUInt16LE(offset + 30)
    const commentLength = buffer.readUInt16LE(offset + 32)
    const externalAttributes = buffer.readUInt32LE(offset + 38)
    const localOffset = buffer.readUInt32LE(offset + 42)

    if (offset + 46 + nameLength > buffer.length) {
      throw new ZipError('bad-zip', 'ZIP 文件名越界')
    }
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength)
    const unixMode = (externalAttributes >>> 16) & 0xffff

    entries.push({
      name,
      method,
      flags,
      crc32: crc,
      compressedSize,
      uncompressedSize,
      localOffset,
      isDirectory: name.endsWith('/') || name.endsWith('\\'),
      isSymlink: (unixMode & 0o170000) === 0o120000,
    })

    offset += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

/**
 * 解压一个 ZIP 条目。
 *
 * @param {Buffer} buffer
 * @param {{ name: string, method: number, flags: number, crc32: number, compressedSize: number, uncompressedSize: number, localOffset: number }} entry
 * @param {number} [maxBytes]
 * @returns {Buffer}
 */
export function readZipEntry(buffer, entry, maxBytes = 32 * 1024 * 1024) {
  if ((entry.flags & 0x1) !== 0) {
    throw new ZipError('encrypted-entry', `ZIP 条目已加密：${entry.name}`)
  }
  if (entry.uncompressedSize > maxBytes) {
    throw new ZipError('entry-too-large', `ZIP 条目过大：${entry.name}`)
  }
  if (entry.localOffset + 30 > buffer.length || buffer.readUInt32LE(entry.localOffset) !== LOCAL_SIGNATURE) {
    throw new ZipError('bad-zip', `ZIP 条目头损坏：${entry.name}`)
  }
  const nameLength = buffer.readUInt16LE(entry.localOffset + 26)
  const extraLength = buffer.readUInt16LE(entry.localOffset + 28)
  const dataStart = entry.localOffset + 30 + nameLength + extraLength
  const dataEnd = dataStart + entry.compressedSize
  if (dataEnd > buffer.length) throw new ZipError('bad-zip', `ZIP 条目数据越界：${entry.name}`)

  const compressed = buffer.subarray(dataStart, dataEnd)
  let data
  if (entry.method === 0) {
    data = Buffer.from(compressed)
  } else if (entry.method === 8) {
    try {
      data = inflateRawSync(compressed)
    } catch (error) {
      throw new ZipError('bad-zip', `解压失败：${entry.name}（${error instanceof Error ? error.message : String(error)}）`)
    }
  } else {
    throw new ZipError('unsupported-compression', `不支持的 ZIP 压缩方式 ${entry.method}：${entry.name}`)
  }

  if (data.length !== entry.uncompressedSize) {
    throw new ZipError('bad-zip', `ZIP 条目长度不符：${entry.name}`)
  }
  if (typeof crc32 === 'function') {
    const actual = crc32(data) >>> 0
    if (actual !== (entry.crc32 >>> 0)) {
      throw new ZipError('bad-zip', `ZIP 条目校验失败：${entry.name}`)
    }
  }
  return data
}
