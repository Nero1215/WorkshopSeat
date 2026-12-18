import {MongoClient} from 'mongodb';
import {appFor} from './app.js';

const client = new MongoClient(process.env.MONGO_URL || 'mongodb://127.0.0.1:27030', {
    serverSelectionTimeoutMS: 5000
});
await client.connect();
const db = client.db(process.env.MONGO_DB || 'workshopseat_demo');
const port = Number(process.env.PORT || 8097);
const server = appFor(db).listen(port, '127.0.0.1', () => {
    console.log('WorkshopSeat http://127.0.0.1:' + port);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(async () => {
        await client.close();
        process.exit(0);
    }));
}
