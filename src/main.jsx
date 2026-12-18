import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';

async function request(path, method = 'GET', body) {
    const response = await fetch('/api/workshops' + path, {
        method,
        headers: body ? {'Content-Type': 'application/json'} : {},
        body: body ? JSON.stringify(body) : undefined
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Request failed');
    return result;
}

function App() {
    const [items, setItems] = useState([]);
    const [title, setTitle] = useState('Demo Java practice');
    const [capacity, setCapacity] = useState('2');
    const [code, setCode] = useState('demo-guest');
    const [busy, setBusy] = useState(true);
    const [message, setMessage] = useState('Loading workshops…');

    async function refresh() {
        setItems(await request(''));
    }

    useEffect(() => {
        let active = true;
        request('').then(rows => {
            if (active) {
                setItems(rows);
                setMessage(rows.length ? 'Workshops loaded.' : 'Create the first demo workshop below.');
            }
        }).catch(error => { if (active) setMessage(error.message); })
            .finally(() => { if (active) setBusy(false); });
        return () => { active = false; };
    }, []);

    async function action(work, success) {
        setBusy(true);
        try {
            await work();
            await refresh();
            setMessage(success);
        } catch (error) {
            setMessage(error.message);
            // A failed join may reflect another person's successful booking.
            try { await refresh(); } catch { /* Keep the original actionable error. */ }
        } finally {
            setBusy(false);
        }
    }

    function create(event) {
        event.preventDefault();
        action(() => request('', 'POST', {title, capacity: Number(capacity)}), 'Workshop created.');
    }

    return <main>
        <header><span className="eyebrow">WORKSHOPSEAT / LOCAL DEMO</span>
            <h1>A small room.<br/>A seat for each guest.</h1>
            <p>Create a workshop, book a seat and cancel without double-counting.</p>
        </header>
        <div className="layout">
            <aside>
                <section><h2>Create workshop</h2><form onSubmit={create}>
                    <label htmlFor="title">Workshop title</label>
                    <input id="title" value={title} onChange={event => setTitle(event.target.value)} required maxLength={80}/>
                    <label htmlFor="capacity">Seats available</label>
                    <input id="capacity" type="number" min="1" max="30" step="1" value={capacity}
                        onChange={event => setCapacity(event.target.value)} required/>
                    <button disabled={busy}>Create workshop</button>
                </form></section>
                <section><h2>Your demo identity</h2>
                    <label htmlFor="code">Attendee code</label>
                    <input id="code" value={code} onChange={event => setCode(event.target.value)} maxLength={30}/>
                    <small>Use a fictional code. Anyone using that code can join or cancel for it in this local demo.</small>
                </section>
            </aside>
            <section className="board"><div className="board-heading"><h2>Latest workshops</h2>
                <button className="secondary" disabled={busy} onClick={() => action(async () => {}, 'Workshops refreshed.')}>Refresh</button>
            </div>
                <p role="status" aria-live="polite" className="message">{message}</p>
                {items.length === 0 && <p>No workshops yet.</p>}
                {items.map(item => {
                    const joined = item.attendees.includes(code.trim().toLowerCase());
                    const full = item.attendees.length >= item.capacity;
                    return <article key={item._id}>
                        <div className="seat-count">{item.capacity - item.attendees.length} seats left</div>
                        <h3>{item.title}</h3>
                        <p>{item.attendees.length} of {item.capacity} seats booked</p>
                        <div className="meter" aria-hidden="true"><span style={{width: (100 * item.attendees.length / item.capacity) + '%'}}/></div>
                        <p className="guests">Demo guests · {item.attendees.join(', ') || 'None yet'}</p>
                        <button disabled={busy || !code.trim() || (!joined && full)}
                            onClick={() => action(() => joined
                                ? request('/' + item._id + '/attendees/' + encodeURIComponent(code.trim()), 'DELETE')
                                : request('/' + item._id + '/attendees', 'POST', {code}),
                            joined ? 'Seat cancelled.' : 'Seat booked.')}>
                            {joined ? 'Cancel my seat' : full ? 'Workshop full' : 'Book a seat'}
                        </button>
                    </article>;
                })}
                <small>Showing the latest 20 workshops. Refresh retrieves current availability.</small>
            </section>
        </div>
    </main>;
}

createRoot(document.getElementById('root')).render(<App/>);
