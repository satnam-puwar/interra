// Use the canonical root-level function path
const fn = require('./locationProcessor/index.js');

const context = { bindingData: { partitionContext: { partitionId: '0' } } };
const events = [
  { properties: {}, systemProperties: {}, body: { foo: 'bar' } },
  { properties: {}, systemProperties: {}, body: { deviceId: 'dev-1' } },
];

fn(context, events)
  .then(() => console.log('ok'))
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
