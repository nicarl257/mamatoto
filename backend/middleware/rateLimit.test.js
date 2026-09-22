const test = require('node:test');
const assert = require('node:assert/strict');
const { checkLimit, rateLimit, _resetAll, _reset } = require('./rateLimit');

test('the first `max` calls in a window pass, the next is limited', () => {
  _reset('k1');
  const now = 1_000_000;
  const opts = { windowMs: 60_000, max: 3 };
  assert.equal(checkLimit('k1', opts, now).limited, false);
  assert.equal(checkLimit('k1', opts, now + 1).limited, false);
  assert.equal(checkLimit('k1', opts, now + 2).limited, false);
  const fourth = checkLimit('k1', opts, now + 3);
  assert.equal(fourth.limited, true);
  assert.equal(fourth.remaining, 0);
});

test('remaining counts down correctly and never goes negative', () => {
  _reset('k2');
  const opts = { windowMs: 60_000, max: 2 };
  assert.equal(checkLimit('k2', opts, 0).remaining, 1);
  assert.equal(checkLimit('k2', opts, 1).remaining, 0);
  assert.equal(checkLimit('k2', opts, 2).remaining, 0);
  assert.equal(checkLimit('k2', opts, 3).remaining, 0);
});

test('the window resets - once resetAt passes, the count starts over', () => {
  _reset('k3');
  const opts = { windowMs: 1000, max: 1 };
  assert.equal(checkLimit('k3', opts, 0).limited, false);
  assert.equal(checkLimit('k3', opts, 500).limited, true, 'still inside the window');
  assert.equal(checkLimit('k3', opts, 1000).limited, false, 'exactly at resetAt starts a fresh window');
  assert.equal(checkLimit('k3', opts, 1001).limited, true, 'and that fresh window has its own limit');
});

test('different keys never share a bucket', () => {
  _reset('a'); _reset('b');
  const opts = { windowMs: 60_000, max: 1 };
  assert.equal(checkLimit('a', opts, 0).limited, false);
  assert.equal(checkLimit('b', opts, 0).limited, false, 'a different key is unaffected by a\'s usage');
  assert.equal(checkLimit('a', opts, 1).limited, true);
});

test('rateLimit() middleware calls next() under the limit and returns 429 over it, with headers', () => {
  _resetAll();
  const mw = rateLimit({ windowMs: 60_000, max: 2, keyFn: () => 'mw-key' });
  const makeRes = () => {
    const headers = {};
    const res = { statusCode: 200, body: undefined, headers };
    res.set = (k, v) => { headers[k] = v; return res; };
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (b) => { res.body = b; return res; };
    return res;
  };
  const req = { ip: '10.0.0.1' };

  let calls = 0;
  const next = () => { calls += 1; };

  mw(req, makeRes(), next);
  mw(req, makeRes(), next);
  assert.equal(calls, 2, 'first two calls pass through');

  const blockedRes = makeRes();
  mw(req, blockedRes, next);
  assert.equal(calls, 2, 'third call never reaches next()');
  assert.equal(blockedRes.statusCode, 429);
  assert.match(blockedRes.body.message, /Too many/);
  assert.equal(blockedRes.headers['X-RateLimit-Limit'], '2');
  assert.equal(blockedRes.headers['X-RateLimit-Remaining'], '0');
  assert.ok('Retry-After' in blockedRes.headers);
});

test('rateLimit() defaults to keying on req.ip - two different IPs get independent limits', () => {
  _resetAll();
  const mw = rateLimit({ windowMs: 60_000, max: 1 });
  const res = () => ({ set() { return this; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } });
  let calls = 0;
  const next = () => { calls += 1; };

  mw({ ip: '1.1.1.1' }, res(), next);
  mw({ ip: '2.2.2.2' }, res(), next);
  assert.equal(calls, 2, 'both first requests from different IPs pass');

  const secondFromFirst = res();
  mw({ ip: '1.1.1.1' }, secondFromFirst, next);
  assert.equal(secondFromFirst.statusCode, 429, 'a second request from the SAME ip is blocked');
});
