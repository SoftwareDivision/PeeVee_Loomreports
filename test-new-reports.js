const https = require('http');

const endpoints = [
    '/api/Reports/knotting-gaitting',
    '/api/Reports/detentions',
    '/api/Reports/machine-wise'
];

endpoints.forEach(path => {
    const options = {
        hostname: 'localhost',
        port: 5178,
        path: path,
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
    };

    const req = https.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
            console.log(`\n--- ${path} ---`);
            console.log(`STATUS: ${res.statusCode}`);
            try {
                const json = JSON.parse(data);
                // Print first 2 items or valid part of check
                if (path.includes('machine-wise')) {
                    console.log(JSON.stringify(json.machines ? json.machines.slice(0, 2) : json, null, 2));
                } else {
                    console.log(JSON.stringify(Array.isArray(json) ? json.slice(0, 2) : json, null, 2));
                }
            } catch (e) {
                console.log(data);
            }
        });
    });

    req.on('error', (e) => {
        console.error(`problem with request ${path}: ${e.message}`);
    });

    req.end();
});
