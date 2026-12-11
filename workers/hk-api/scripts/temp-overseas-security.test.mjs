/**
 * Security regression tests (Node built-in test runner, no extra deps).
 * Run: node --test scripts/temp-overseas-security.test.mjs
 */

import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, privateDecrypt, publicEncrypt, constants } from 'node:crypto'
import test from 'node:test'

function csvCellLocal(value) {
  if (value == null) return ''
  let text = String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

test('csv formula injection prefix', () => {
  assert.equal(csvCellLocal('=CMD()'), "'=CMD()")
  assert.equal(csvCellLocal('+1+1'), "'+1+1")
  assert.equal(csvCellLocal('@SUM(A1)'), "'@SUM(A1)")
  assert.equal(csvCellLocal('正常姓名'), '正常姓名')
})

test('AES-GCM unique IV and round-trip', async () => {
  const keyBytes = crypto.getRandomValues(new Uint8Array(32))
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ])
  const payload = JSON.stringify({ student_no: 'A1234567', name: '測試' })
  const iv1 = crypto.getRandomValues(new Uint8Array(12))
  const iv2 = crypto.getRandomValues(new Uint8Array(12))
  const ct1 = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv1 }, key, new TextEncoder().encode(payload)),
  )
  const ct2 = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv2 }, key, new TextEncoder().encode(payload)),
  )
  assert.notDeepEqual([...ct1], [...ct2])
  const plain = new TextDecoder().decode(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv1 }, key, ct1),
  )
  assert.equal(plain, payload)
})

test('AES-GCM rejects tampered ciphertext', async () => {
  const keyBytes = crypto.getRandomValues(new Uint8Array(32))
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode('{"ok":true}')),
  )
  ct[0] ^= 0xff
  await assert.rejects(() => crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct))
})

test('RSA-OAEP wraps AES-256 key', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicExponent: 0x10001,
  })
  const aes = crypto.getRandomValues(new Uint8Array(32))
  const ek = publicEncrypt(
    { key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    Buffer.from(aes),
  )
  const raw = privateDecrypt(
    { key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    ek,
  )
  assert.deepEqual(Uint8Array.from(raw), aes)
  assert.equal(createHash('sha256').update(aes).digest('hex').length, 64)
})

function detectProofKind(bytes) {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)
    return 'pdf'
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  return null
}

test('attachment magic-byte detection', () => {
  assert.equal(detectProofKind(Uint8Array.of(0x25, 0x50, 0x44, 0x46, 0x2d)), 'pdf')
  assert.equal(detectProofKind(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)), 'jpeg')
  assert.equal(detectProofKind(Uint8Array.of(0x00, 0x01)), null)
})
