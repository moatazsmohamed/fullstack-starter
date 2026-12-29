// Frozen v1 consumer fixture: only the original route, limit, fields and 503 shape.
// Intentionally imports no current implementation or shared response types.
import assert from 'node:assert/strict';

export function consumeV1(status, payload) {
  if (status === 503) {
    assert.deepEqual(payload, { resources: [], error: 'resources_unavailable' });
    return null;
  }
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(payload), ['resources']);
  assert.ok(Array.isArray(payload.resources));
  return payload.resources.map((row) => {
    assert.deepEqual(Object.keys(row).sort(), ['description', 'slug', 'title']);
    for (const value of Object.values(row)) assert.equal(typeof value, 'string');
    return row.slug + ':' + row.title;
  });
}

export async function runLegacyResourceClient(baseUrl, expected) {
  const originalSeedFixture = [
    'quick-start-guide:دليل البدء السريع',
    'rtl-interface-notes:ملاحظات واجهات RTL',
    'safe-api-basics:أساسيات واجهة API الآمنة',
  ];
  const legacyDefault = await fetch(baseUrl + '/api/resources');
  const legacyRows = consumeV1(legacyDefault.status, await legacyDefault.json());
  for (const known of originalSeedFixture)
    assert.ok(legacyRows.includes(known), 'original seed text must remain intact');
  for (const query of ['', '?limit=1', '?limit=invalid', '?ignored=1']) {
    const response = await fetch(baseUrl + '/api/resources' + query);
    const result = consumeV1(response.status, await response.json());
    const records = query === '?limit=1' ? expected.slice(0, 1) : expected;
    assert.deepEqual(
      result,
      records.map((row) => row.slug + ':' + row.title),
    );
  }
}
