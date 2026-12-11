/**
 * Offline / staging helper: encrypt legacy plaintext payload_json rows to at-rest v2.
 *
 * DOES NOT run against production automatically.
 * Usage (after explicit approval + backup):
 *   node scripts/temp-overseas-encrypt-legacy.mjs --dry-run
 *   node scripts/temp-overseas-encrypt-legacy.mjs --apply
 *
 * Requires env:
 *   HK_TEMP_OVERSEAS_DATA_KEY  (base64 32 bytes)
 *   And wrangler d1 execute access for the target DB (manual).
 *
 * This script only validates local crypto helpers and prints SQL templates —
 * operators must apply UPDATE statements via approved D1 console / wrangler.
 */

import assert from 'node:assert/strict'
import { webcrypto } from 'node:crypto'

const crypto = webcrypto

function b64ToBytes(b64) {
  return Uint8Array.from(Buffer.from(b64, 'base64'))
}
function bytesToB64(bytes) {
  return Buffer.from(bytes).toString('base64')
}

async function encryptV2(keyBytes, recordId, payloadObject) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const aad = new TextEncoder().encode(`temp_overseas|v2|${recordId}`)
  const plain = new TextEncoder().encode(JSON.stringify(payloadObject))
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, plain),
  )
  const envelope = {
    _enc: 'd1',
    v: 2,
    kid: 'k1',
    iv: bytesToB64(iv),
    ct: bytesToB64(ct),
  }
  const stored = JSON.stringify(envelope)
  // round-trip verify
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: aad },
    key,
    ct,
  )
  assert.equal(new TextDecoder().decode(plainBuf), JSON.stringify(payloadObject))
  return stored
}

async function main() {
  const apply = process.argv.includes('--apply')
  const keyB64 = process.env.HK_TEMP_OVERSEAS_DATA_KEY?.trim()
  if (!keyB64) {
    console.error('Missing HK_TEMP_OVERSEAS_DATA_KEY')
    process.exit(1)
  }
  const keyBytes = b64ToBytes(keyB64)
  if (keyBytes.byteLength !== 32) {
    console.error('HK_TEMP_OVERSEAS_DATA_KEY must decode to 32 bytes')
    process.exit(1)
  }

  // Synthetic sample only — never load real student PII into CI logs.
  const sampleId = 'migrationtest0001'
  const sample = { student_no: 'TEST0001', name: '合成測試' }
  const encrypted = await encryptV2(keyBytes, sampleId, sample)

  console.log(
    JSON.stringify(
      {
        mode: apply ? 'apply-requested' : 'dry-run',
        note: 'Production migration requires explicit approval, D1 backup, and operator-run UPDATEs.',
        sample_envelope_keys: Object.keys(JSON.parse(encrypted)),
        sql_detect_plaintext: `SELECT id, student_no, length(payload_json) AS n
FROM temp_overseas_submissions
WHERE json_extract(payload_json, '$._enc') IS NULL
LIMIT 50;`,
        sql_void_duplicate_actives: `-- keep newest active per student_no, void older
UPDATE temp_overseas_submissions
SET voided_at = datetime('now'), updated_at = datetime('now')
WHERE id IN (
  SELECT id FROM (
    SELECT id,
           ROW_NUMBER() OVER (PARTITION BY student_no ORDER BY updated_at DESC) AS rn
    FROM temp_overseas_submissions
    WHERE voided_at IS NULL
  ) WHERE rn > 1
);`,
        next_steps: [
          '1. Backup D1',
          '2. Void duplicate actives if any',
          '3. Apply migration 0004 unique index',
          '4. Encrypt each plaintext row offline and UPDATE by id',
          '5. Verify counts + decrypt sample',
        ],
      },
      null,
      2,
    ),
  )
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'failed')
  process.exit(1)
})
