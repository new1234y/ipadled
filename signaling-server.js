// Simple WebSocket signaling server
// Usage: node signaling-server.js
var WebSocketServer = require('ws').Server
var port = process.env.PORT || 3000

var wss = new WebSocketServer({ port: port })
console.log('Signaling server listening on port ' + port)

var clients = {} // id -> ws, role info

function makeId() {
  return Math.random().toString(36).substr(2, 9)
}

wss.on('connection', function (ws) {
  var id = makeId()
  clients[id] = { ws: ws, role: null }

  ws.send(JSON.stringify({ type: 'registered', id: id }))

  ws.on('message', function (msg) {
    var data = null
    try { data = JSON.parse(msg) } catch (e) { return }

    if (!data || !data.type) return

    switch (data.type) {
      case 'register':
        clients[id].role = data.role || null
        break

      case 'offer':
        // data.to expected
        if (data.to && clients[data.to] && clients[data.to].ws.readyState === 1) {
          clients[data.to].ws.send(JSON.stringify({ type: 'offer', offer: data.offer, from: id }))
        }
        break

      case 'answer':
        if (data.to && clients[data.to] && clients[data.to].ws.readyState === 1) {
          clients[data.to].ws.send(JSON.stringify({ type: 'answer', answer: data.answer, from: id }))
        }
        break

      case 'ice':
        // broadcast ICE to all (simple) or to specific 'to'
        if (data.to && clients[data.to] && clients[data.to].ws.readyState === 1) {
          clients[data.to].ws.send(JSON.stringify({ type: 'ice', candidate: data.candidate, from: id }))
        } else {
          // fallback broadcast
          Object.keys(clients).forEach(function (k) {
            if (clients[k].ws.readyState === 1 && k !== id) {
              clients[k].ws.send(JSON.stringify({ type: 'ice', candidate: data.candidate, from: id }))
            }
          })
        }
        break

      case 'relay':
        // generic relay: for convenience, broadcast to all displays
        Object.keys(clients).forEach(function (k) {
          if (clients[k].ws.readyState === 1 && k !== id) {
            clients[k].ws.send(JSON.stringify({ type: 'relay', data: data.data, from: id }))
          }
        })
        break
    }
  })

  ws.on('close', function () {
    delete clients[id]
  })
})
