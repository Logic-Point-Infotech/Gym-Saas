// macromate-backend/scripts/interceptDbStartup.js
// Child Process Database Startup Preload Instrumentation Module

const net = require('net');
const { Client } = require('pg');

let connectionAttemptCount = 0;

// Intercept low-level socket connections inside the child process
const originalSocketConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.trim()) {
    connectionAttemptCount++;
    if (process.send) {
      process.send({ type: 'CONNECTION_ATTEMPT', count: connectionAttemptCount, args });
    }
  }
  return originalSocketConnect.apply(this, args);
};

// Intercept pg Client connect calls
const originalPgConnect = Client.prototype.connect;
Client.prototype.connect = function (...args) {
  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.trim()) {
    connectionAttemptCount++;
    if (process.send) {
      process.send({ type: 'CONNECTION_ATTEMPT', count: connectionAttemptCount });
    }
  }
  return originalPgConnect.apply(this, args);
};

// Notify parent test runner that instrumentation is active inside child process
if (process.send) {
  process.send({ type: 'INSTRUMENTATION_READY', pid: process.pid });
}
