import express from 'express';
import {ObjectId} from 'mongodb';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function fields(body, names) {
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).length !== names.length || Object.keys(body).some(key => !names.includes(key))) {
        throw new ApiError(400, 'Unexpected or missing fields');
    }
}

function attendeeCode(value) {
    if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,30}$/.test(value.trim())) {
        throw new ApiError(400, 'Use a demo attendee code with 1–30 letters, digits, underscores or hyphens');
    }
    return value.trim().toLowerCase();
}

export function appFor(db) {
    const app = express();
    const workshops = db.collection('workshops');
    app.disable('x-powered-by');
    app.use(express.json({limit: '8kb'}));
    app.get('/api/workshops', async (req, res) => {
        if (Object.keys(req.query).length) throw new ApiError(400, 'Query parameters are not supported');
        res.json(await workshops.find().sort({_id: -1}).limit(20).toArray());
    });
    app.post('/api/workshops', async (req, res) => {
        fields(req.body, ['title', 'capacity']);
        const {title, capacity} = req.body;
        if (typeof title !== 'string' || !title.trim() || title.trim().length > 80 ||
            /[\x00-\x1f\x7f]/.test(title) || !Number.isInteger(capacity) || capacity < 1 || capacity > 30) {
            throw new ApiError(400, 'Use a title (1–80 characters) and capacity (1–30 whole seats)');
        }
        const workshop = {_id: new ObjectId(), title: title.trim(), capacity, attendees: []};
        await workshops.insertOne(workshop);
        res.status(201).json(workshop);
    });
    app.param('id', (req, res, next, value) => {
        if (!/^[a-fA-F0-9]{24}$/.test(value)) return next(new ApiError(400, 'Invalid workshop ID'));
        req.workshopId = new ObjectId(value);
        next();
    });
    app.get('/api/workshops/:id', async (req, res) => {
        const workshop = await workshops.findOne({_id: req.workshopId});
        if (!workshop) throw new ApiError(404, 'Workshop not found');
        res.json(workshop);
    });
    app.post('/api/workshops/:id/attendees', async (req, res) => {
        fields(req.body, ['code']);
        const code = attendeeCode(req.body.code);
        const workshop = await workshops.findOneAndUpdate({
            _id: req.workshopId,
            attendees: {$ne: code},
            $expr: {$lt: [{$size: '$attendees'}, '$capacity']}
        }, {$push: {attendees: code}}, {returnDocument: 'after'});
        if (workshop) return res.json(workshop);
        const current = await workshops.findOne({_id: req.workshopId});
        if (!current) throw new ApiError(404, 'Workshop not found');
        if (current.attendees.includes(code)) return res.json(current);
        throw new ApiError(409, 'All seats are booked. Refresh to see current availability.');
    });
    app.delete('/api/workshops/:id/attendees/:code', async (req, res) => {
        const code = attendeeCode(req.params.code);
        const workshop = await workshops.findOneAndUpdate(
            {_id: req.workshopId}, {$pull: {attendees: code}}, {returnDocument: 'after'});
        if (!workshop) throw new ApiError(404, 'Workshop not found');
        res.json(workshop);
    });
    app.use('/api', (req, res) => res.status(404).json({error: 'API route not found'}));
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
    app.use(express.static(root));
    app.use((error, req, res, next) => {
        const status = error.status || 500;
        if (status === 500) console.error('WorkshopSeat request failed', error);
        res.status(status).json({error: status === 500 ? 'Server error' : error.message});
    });
    return app;
}
