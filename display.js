/* Code ES5 compatible iOS 12 */
;(() => {
  var peer = null
  var conn = null
  var ws = null
  var dataChannel = null
  var matrix = {}
  var matrixElement = document.getElementById("matrix")
  var hudElement = document.getElementById("hud")
  var peerIdElement = document.getElementById("peer-id")
  var statusElement = document.getElementById("connection-status")
  var hideTimer = null
  var density = 20
  var screenRatio = window.innerWidth / window.innerHeight
  var cols = Math.round(screenRatio * density)
  var rows = density

  // Initialize WebSocket signaling and prepare to accept offers
  function initSignaling() {
    var urlParams = (function () {
      var p = {};
      try { location.search.substring(1).split('&').forEach(function (pair) { var kv = pair.split('='); if (kv[0]) p[kv[0]] = decodeURIComponent(kv[1] || '') }) } catch (e) {}
      return p
    })()

    var defaultSig = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.hostname + ':3000'
    var sigUrl = urlParams.sig || defaultSig
    try {
      ws = new WebSocket(sigUrl)
    } catch (e) {
      console.error('WS error', e)
      return
    }

    ws.onopen = function () {
      console.log('Signaling connected')
      // register as display so controllers can target us
      ws.send(JSON.stringify({ type: 'register', role: 'display' }))
    }

    ws.onmessage = function (evt) {
      var data = null
      try { data = JSON.parse(evt.data) } catch (e) { return }

      if (!data || !data.type) return

      switch (data.type) {
        case 'registered':
          if (data.id) {
            peerIdElement.textContent = data.id
          }
          break
        case 'offer':
          handleOfferFromController(data.offer, data.from)
          break

        case 'ice':
          if (data.candidate && pc) {
            try { pc.addIceCandidate(new RTCIceCandidate(data.candidate)) } catch (e) {}
          }
          break
      }
    }

    ws.onerror = function (err) { console.error('WS error', err) }
  }

  var pc = null

  function createPeerConnection() {
    var cfg = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }
    pc = new RTCPeerConnection(cfg)

    pc.onicecandidate = function (evt) {
      if (evt.candidate && ws && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'ice', candidate: evt.candidate }))
      }
    }

    pc.ondatachannel = function (evt) {
      dataChannel = evt.channel
      dataChannel.onopen = function () {
        statusElement.textContent = 'Connecté'
        statusElement.className = 'status-connected'
      }
      dataChannel.onmessage = function (evt) {
        try { var payload = JSON.parse(evt.data) } catch (e) { return }
        handleCommand(payload)
      }
      dataChannel.onclose = function () {
        statusElement.textContent = 'Déconnecté'
        statusElement.className = 'status-disconnected'
      }
    }
  }

  function handleOfferFromController(offer, from) {
    createPeerConnection()
    pc.setRemoteDescription(new RTCSessionDescription(offer)).then(function () {
      return pc.createAnswer()
    }).then(function (answer) {
      return pc.setLocalDescription(answer)
    }).then(function () {
      if (ws && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'answer', answer: pc.localDescription, to: from }))
      }
    }).catch(function (err) { console.error('Answer error', err) })
  }

  // Créer la matrice
  function createMatrix() {
    matrixElement.innerHTML = ""
    matrix = {}

    var pixelSize = Math.min((window.innerWidth - 40) / cols, (window.innerHeight - 40) / rows)

    for (var i = 0; i < rows; i++) {
      var row = document.createElement("div")
      row.className = "matrix-row"

      for (var j = 0; j < cols; j++) {
        var pixel = document.createElement("div")
        pixel.className = "led-pixel"
        pixel.style.width = pixelSize + "px"
        pixel.style.height = pixelSize + "px"

        var name = String.fromCharCode(65 + i) + (j + 1)
        pixel.dataset.name = name
        matrix[name] = pixel

        row.appendChild(pixel)
      }

      matrixElement.appendChild(row)
    }
  }

  // Gérer les commandes
  function handleCommand(data) {
    if (!data || !data.type) return

    switch (data.type) {
      case "ledOn":
        if (data.name && data.color && matrix[data.name]) {
          matrix[data.name].style.backgroundColor = data.color
          matrix[data.name].style.color = data.color
          matrix[data.name].classList.add("on")
        }
        break

      case "ledOff":
        if (data.name && matrix[data.name]) {
          matrix[data.name].style.backgroundColor = "#1a1a1a"
          matrix[data.name].classList.remove("on")
        }
        break

      case "clearMatrix":
        Object.keys(matrix).forEach((name) => {
          matrix[name].style.backgroundColor = "#1a1a1a"
          matrix[name].classList.remove("on")
        })
        break

      case "fillMatrix":
        if (data.color) {
          Object.keys(matrix).forEach((name) => {
            matrix[name].style.backgroundColor = data.color
            matrix[name].style.color = data.color
            matrix[name].classList.add("on")
          })
        }
        break

      case "imageData":
        if (data.matrix) {
          Object.keys(matrix).forEach((name) => {
            if (data.matrix[name]) {
              matrix[name].style.backgroundColor = data.matrix[name]
              matrix[name].style.color = data.matrix[name]
              matrix[name].classList.add("on")
            } else {
              matrix[name].style.backgroundColor = "#1a1a1a"
              matrix[name].classList.remove("on")
            }
          })
        }
        break

      case "setPixelDensity":
        if (data.density) {
          density = data.density
          cols = Math.round(screenRatio * density)
          rows = density
          createMatrix()
        }
        break
    }
  }

  // Gérer le masquage du HUD
  function startHideTimer() {
    clearTimeout(hideTimer)
    hudElement.classList.remove("hidden")

    hideTimer = setTimeout(() => {
      hudElement.classList.add("hidden")
    }, 5000)
  }

  // Événements tactiles pour réafficher le HUD
  document.addEventListener("touchstart", startHideTimer)
  document.addEventListener("click", startHideTimer)

  // Redimensionnement
  window.addEventListener("resize", () => {
    screenRatio = window.innerWidth / window.innerHeight
    cols = Math.round(screenRatio * density)
    createMatrix()
  })

  // Initialisation
  createMatrix()
  initSignaling()
})()
