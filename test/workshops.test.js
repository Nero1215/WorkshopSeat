import {test, before, after, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {MongoClient, ObjectId} from 'mongodb';
import {appFor} from '../server/app.js';

const client = new MongoClient(process.env.MONGO_URL || 'mongodb://127.0.0.1:27030', {serverSelectionTimeoutMS: 5000});
let db, server, base;

async function start() {
    server = appFor(db).listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    base = 'http://127.0.0.1:' + server.address().port;
}
before(async () => {
    await client.connect();
    db = client.db('workshopseat_test_' + new ObjectId());
    await start();
});
after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    if (db) await db.dropDatabase();
    await client.close();
});
beforeEach(async () => db.collection('workshops').deleteMany({}));

async function call(method, path, body) {
    const response = await fetch(base + '/api/workshops' + path, {
        method, headers: {'Content-Type': 'application/json'}, body: body === undefined ? undefined : JSON.stringify(body)
    });
    return {status: response.status, data: await response.json()};
}
async function create(capacity = 2, title = 'Demo practice') {
    const response = await call('POST', '', {title, capacity});
    assert.equal(response.status, 201);
    return response.data;
}
const join = (id, code) => call('POST', '/' + id + '/attendees', {code});

test('create, list and retrieve', async () => {
    const row = await create();
    assert.equal((await call('GET', '')).data.length, 1);
    assert.deepEqual((await call('GET', '/' + row._id)).data, row);
});

test('one seat has exactly one concurrent winner', async () => {
    const row = await create(1);
    const replies = await Promise.all(Array.from({length: 12}, (_, i) => join(row._id, 'guest-' + i)));
    assert.equal(replies.filter(reply => reply.status === 200).length, 1);
    assert.equal(replies.filter(reply => reply.status === 409).length, 11);
    assert.equal((await call('GET', '/' + row._id)).data.attendees.length, 1);
});

test('parallel retries occupy one seat', async () => {
    const row = await create(1);
    const replies = await Promise.all(Array.from({length: 12}, () => join(row._id, 'Demo-Guest')));
    assert.ok(replies.every(reply => reply.status === 200));
    assert.deepEqual((await call('GET', '/' + row._id)).data.attendees, ['demo-guest']);
});

test('cancel is repeatable and frees capacity', async () => {
    const row = await create(1);
    await join(row._id, 'one');
    assert.equal((await join(row._id, 'two')).status, 409);
    for (let i = 0; i < 2; i++) assert.equal((await call('DELETE', '/' + row._id + '/attendees/ONE')).status, 200);
    assert.equal((await join(row._id, 'two')).status, 200);
    assert.deepEqual((await call('GET', '/' + row._id)).data.attendees, ['two']);
});

test('invalid fields and query operators rejected', async () => {
    for (const body of [{title:'',capacity:2},{title:'Demo',capacity:1.5},{title:'Demo',capacity:31},
        {title:{$gt:''},capacity:2},{title:'Demo',capacity:2,extra:1},null]) {
        assert.equal((await call('POST', '', body)).status, 400);
    }
    const row = await create();
    for (const code of ['', {'$ne':null}, 'bad code', 'x'.repeat(31)]) {
        assert.equal((await join(row._id, code)).status, 400);
    }
    assert.equal((await call('GET', '?q[$ne]=x')).status, 400);
    assert.deepEqual((await call('GET', '/' + row._id)).data.attendees, []);
});

test('invalid and missing IDs use clear status codes', async () => {
    assert.equal((await call('GET', '/invalid')).status, 400);
    assert.equal((await join(new ObjectId(), 'demo')).status, 404);
    assert.equal((await call('DELETE', '/' + new ObjectId() + '/attendees/demo')).status, 404);
});

test('listing is bounded to latest twenty', async () => {
    for (let i = 0; i < 21; i++) await create(2, 'Demo ' + i);
    const rows = (await call('GET', '')).data;
    assert.equal(rows.length, 20);
    assert.equal(rows[0].title, 'Demo 20');
    assert.equal(rows.at(-1).title, 'Demo 1');
});

test('HTTP server restart preserves database state', async () => {
    const row = await create();
    await join(row._id, 'demo');
    await new Promise(resolve => server.close(resolve));
    await start();
    assert.deepEqual((await call('GET', '/' + row._id)).data.attendees, ['demo']);
});
