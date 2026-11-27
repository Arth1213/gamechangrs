// Defense-in-depth for the recovery Node processes, not a hostile-code sandbox.
// Restored database services additionally have VM firewall egress filtering.
import net from 'node:net';
import tls from 'node:tls';
import dns from 'node:dns';
import { syncBuiltinESMExports } from 'node:module';

function allow(host) {
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) {
    const error = new Error('Non-loopback network access blocked during recovery');
    error.code = 'RECOVERY_NETWORK_BLOCKED';
    throw error;
  }
}
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const arg = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (typeof arg === 'object') { if (arg.path) allow(null); allow(arg.host || 'localhost'); }
  else { if (typeof arg === 'string' && !/^\d+$/.test(arg)) allow(null); allow(typeof args[1] === 'string' ? args[1] : 'localhost'); }
  return connect.apply(this, args);
};
const tlsConnect = tls.connect;
tls.connect = function (...args) { const o = args.find(x => x && typeof x === 'object'); allow(o?.host || (typeof args[1] === 'string' ? args[1] : 'localhost')); return tlsConnect.apply(this, args); };
const lookup = dns.lookup;
dns.lookup = function (host, ...args) { allow(host); return lookup.call(this, host, ...args); };
const fetchLocal = globalThis.fetch;
globalThis.fetch = function (input, init) { allow(new URL(input instanceof Request ? input.url : input).hostname); return fetchLocal(input, init); };
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  if (typeof args[0] === 'object') { args[0] = { ...args[0], host: '127.0.0.1' }; if (args[0].path) allow(null); }
  else if (typeof args[0] === 'number') { if (typeof args[1] === 'string') args[1] = '127.0.0.1'; else args.splice(1, 0, '127.0.0.1'); }
  else allow(null);
  return listen.apply(this, args);
};
syncBuiltinESMExports();
