// Root entrypoint for Azure Functions v4 worker
// This file re-exports the locationProcessor handler

module.exports = {
  locationProcessor: require('./locationProcessor/index.js')
};
