class ByteReader {
  constructor(bytes) {
    this.bytes = bytes
    this.offset = 0
  }
  /**
   * @returns {boolean}
   */
  hasMore() {
    return this.offset < this.bytes.length
  }
  /**
   * @param {number} length
   * @returns {Uint8Array}
   */
  readBytes(length) {
    const value = this.bytes.slice(this.offset, this.offset + length)
    this.offset += length
    return value
  }
  /**
   * @param {boolean} [aligned=false]
   * @returns {number}
   */
  readUint32(aligned = false) {
    if (aligned && this.offset % 4 !== 0) {
      this.offset += 4 - (this.offset % 4)
    }
    const value = new Uint32Array(this.bytes.slice(this.offset, this.offset + 4).buffer)[0]
    this.offset += 4
    return value
  }
  /**
   * @returns {number}
   */
  readUint8() {
    const value = this.bytes[this.offset]
    this.offset += 1
    return value
  }
  /**
   * @returns {string}
   */
  readChar() {
    const value = String.fromCharCode(this.bytes[this.offset])
    this.offset += 1
    return value
  }
  /**
   * @param {number} length
   * @returns {string}
   */
  readString(length) {
    const value = String.fromCharCode(...this.readBytes(length))
    return value
  }
  /**
   * @param {boolean} [aligned=false]
   * @returns {number}
   */
  readInt16(aligned = false) {
    if (aligned && this.offset % 2 !== 0) {
      this.offset += 2 - (this.offset % 2)
    }
    const value = new Int16Array(this.bytes.slice(this.offset, this.offset + 2).buffer)[0]
    this.offset += 2
    return value
  }
  /**
   * @returns {boolean}
   */
  readBoolean() {
    const value = this.readUint8() !== 0
    return value
  }
  /**
   * @param {boolean} [aligned=false]
   * @returns {number}
   */
  readInt32(aligned = false) {
    if (aligned && this.offset % 4 !== 0) {
      this.offset += 4 - (this.offset % 4)
    }
    const value = new Int32Array(this.bytes.slice(this.offset, this.offset + 4).buffer)[0]
    this.offset += 4
    return value
  }
  /**
   * @param {boolean} [aligned=false]
   * @returns {number}
   */
  readFloat32(aligned = false) {
    if (aligned && this.offset % 4 !== 0) {
      this.offset += 4 - (this.offset % 4)
    }
    const value = new Float32Array(this.bytes.slice(this.offset, this.offset + 4).buffer)[0]
    this.offset += 4
    return value
  }
  /**
   * @param {boolean} [aligned=false]
   * @returns {bigint}
   */
  readInt64(aligned = false) {
    if (aligned && this.offset % 8 !== 0) {
      this.offset += 8 - (this.offset % 8)
    }
    const value = new BigInt64Array(this.bytes.slice(this.offset, this.offset + 8).buffer)[0]
    this.offset += 8
    return value
  }
  /**
   * @param {boolean} [aligned=false]
   * @returns {number}
   */
  readFloat64(aligned = false) {
    if (aligned && this.offset % 8 !== 0) {
      this.offset += 8 - (this.offset % 8)
    }
    const value = new Float64Array(this.bytes.slice(this.offset, this.offset + 8).buffer)[0]
    this.offset += 8
    return value
  }
  /**
   * @param {boolean} [aligned=false]
   * @param {number} [dataWidth=4]
   * @returns {Promise<Uint8Array>}
   */
  async FBX_array(aligned = false, dataWidth = 4) {
    if (aligned && this.offset % 4 !== 0) {
      this.offset += 4 - (this.offset % 4)
    }
    if (this.bytes.length - this.offset < 12) {
      throw new Error("Incomplete FBX array header")
    }
    const arrayLength = this.readUint32(aligned)
    const encoding = this.readUint32(aligned)
    const compressedLength = this.readUint32(aligned)
    if (aligned && this.offset % dataWidth !== 0) {
      this.offset += dataWidth - (this.offset % dataWidth)
    }
    if (compressedLength > this.bytes.length - this.offset) {
      throw new Error("FBX array contents exceed file length")
    }
    const compressedArrayBuffer = this.readBytes(compressedLength)
    let decompressed
    switch (encoding) {
      case 0:
        decompressed = compressedArrayBuffer
        break
      case 1:
        decompressed = await inflate(compressedArrayBuffer)
        break
      default:
        throw new Error("Unsupported encoding: " + encoding)
    }
    if (decompressed.byteLength !== arrayLength * dataWidth) {
      throw new Error("Decoded FBX array length mismatch")
    }
    return decompressed
  }
  /**
   * @param {number} offset
   * @returns {Uint8Array}
   */
  readUntil(offset) {
    const value = this.bytes.slice(this.offset, offset)
    this.offset = offset
    return value
  }
}

/**
 * Inflate a deflate-compressed Uint8Array using the browser's DecompressionStream API.
 * @param {Uint8Array} data
 * @returns {Promise<Uint8Array>}
 */
async function inflate(data) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error("This browser does not support DecompressionStream")
  }
  // The "deflate" stream format includes the zlib header and checksum.
  const stream = new Blob([data]).stream()
    .pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}