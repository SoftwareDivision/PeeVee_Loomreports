
import fetch from 'node-fetch';

async function testSummary() {
    const url = 'http://localhost:5000/api/Reports/summary?date=2026-02-19';
    try {
        const res = await fetch(url);
        console.log('Status:', res.status);
        const data = await res.json();
        console.log('Keys in result:', Object.keys(data));
        console.log('Overall data:', JSON.stringify(data.overall || data.Overall, null, 2));
    } catch (e) {
        console.error('Error:', e.message);
    }
}

testSummary();
