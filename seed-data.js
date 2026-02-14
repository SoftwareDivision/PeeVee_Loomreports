const https = require('http');

const today = new Date().toISOString().split('T')[0];

const data = [
    {
        "ProductionDate": today,
        "ShiftName": "A",
        "LoomNo": 1,
        "SortNo": "SORT-101",
        "ProductionMeters": 150.5,
        "Efficiency": 85.5,
        "RPM": 500,
        "RunMinutes": 450,
        "StopMinutes": 30
    },
    {
        "ProductionDate": today,
        "ShiftName": "A",
        "LoomNo": 2,
        "SortNo": "SORT-102",
        "ProductionMeters": 160.0,
        "Efficiency": 90.0,
        "RPM": 510,
        "RunMinutes": 470,
        "StopMinutes": 10
    },
    {
        "ProductionDate": today,
        "ShiftName": "B",
        "LoomNo": 1,
        "SortNo": "SORT-101",
        "ProductionMeters": 140.0,
        "Efficiency": 80.0,
        "RPM": 500,
        "RunMinutes": 440,
        "StopMinutes": 40
    },
    {
        "ProductionDate": today,
        "ShiftName": "A",
        "LoomNo": 3,
        "SortNo": "SORT-103",
        "ProductionMeters": 0,
        "Efficiency": 0,
        "StopMinutes": 480, // Full detention
        "RunMinutes": 0
    }
];

const postData = JSON.stringify(data);

const options = {
    hostname: 'localhost',
    port: 5178,
    path: '/api/Production/upload',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
    }
};

const req = https.request(options, (res) => {
    console.log(`STATUS: ${res.statusCode}`);
    res.setEncoding('utf8');
    res.on('data', (chunk) => {
        console.log(`BODY: ${chunk}`);
    });
    res.on('end', () => {
        console.log('Seed completed.');
    });
});

req.on('error', (e) => {
    console.error(`problem with request: ${e.message}`);
});

req.write(postData);
req.end();
