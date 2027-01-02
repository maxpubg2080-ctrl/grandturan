import test from 'node:test';
import assert from 'node:assert/strict';
import { isChatOwnedByUser, ownerViewScope, personalChatScope, scopeSql } from './scope';

test('xodim only sees own records inside own firm', () => {
  const sc = scopeSql('s', { id: 7, firma_id: 2, rol: 'xodim' });
  assert.equal(sc.sql, 's.firma_id = ? AND s.masul_id = ?');
  assert.deepEqual(sc.params, [2, 7]);
});

test('boshliq sees own firm records but never ega-owned records', () => {
  const sc = scopeSql('s', { id: 5, firma_id: 2, rol: 'boshliq' });
  assert.match(sc.sql, /s\.firma_id = \?/);
  assert.match(sc.sql, /rol = 'ega'/);
  assert.deepEqual(sc.params, [2]);
});

test('ownerViewScope isolates ega mine, specific firm, and all views cleanly', () => {
  const ega = { id: 1, firma_id: null, rol: 'ega' as const };
  assert.deepEqual(ownerViewScope('s', ega, 'mine'), { sql: 's.masul_id = ?', params: [1] });
  assert.deepEqual(ownerViewScope('s', ega, '0'), { sql: 's.masul_id = ?', params: [1] });
  const firmSc = ownerViewScope('s', ega, '3');
  assert.match(firmSc.sql, /s\.firma_id = \?/);
  assert.match(firmSc.sql, /rol = 'ega'/);
  assert.deepEqual(firmSc.params, [3]);
  assert.deepEqual(ownerViewScope('s', ega, 'all'), { sql: '1=1', params: [] });
});

test('personalChatScope locks chats strictly to the logged-in user for every role', () => {
  assert.deepEqual(personalChatScope('c', { id: 1, firma_id: null, rol: 'ega' }), { sql: 'c.masul_id = ?', params: [1] });
  assert.deepEqual(personalChatScope('c', { id: 5, firma_id: 2, rol: 'boshliq' }), { sql: 'c.firma_id = ? AND c.masul_id = ?', params: [2, 5] });
  assert.equal(
    isChatOwnedByUser(
      { firma_id: 2, masul_id: 6, kanal: 'tg', tg_phone: '+998901112233' },
      { id: 5, firma_id: 2, rol: 'boshliq', telegram_raqam: '+998901112233' }
    ),
    false
  );
  assert.equal(
    isChatOwnedByUser(
      { firma_id: 2, masul_id: 5, kanal: 'tg', tg_phone: '+998901112233' },
      { id: 5, firma_id: 2, rol: 'boshliq', telegram_raqam: '+998909998877' }
    ),
    false
  );
});
