/* Code ES5 compatible */
;(() => {
  var peer = null
  var conn = null
  var ws = null
  var dataChannel = null
  var isInitiator = false
  var currentColor = "#ff0000"
  var density = 20
  var matrixState = {}

  var peerIdInput = document.getElementById("peer-id-input")
  var connectBtn = document.getElementById("connect-btn")
  var connectionIndicator = document.getElementById("connection-indicator")
  var densitySlider = document.getElementById("density-slider")
  var densityValue = document.getElementById("density-value")
  var colorPicker = document.getElementById("color-picker")
  var fillBtn = document.getElementById("fill-btn")
  var clearBtn = document.getElementById("clear-btn")
  var imageInput = document.getElementById("image-input")
  var previewMatrix = document.getElementById("preview-matrix")

  // Initialiser PeerJS
  // Initialize WebSocket signaling
  function initSignaling() {
    // Assumption: signaling server will run on same host at port 3000 using ws
    // Allow overriding signaling server with ?sig=ws://host:port or wss://... on the URL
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
      console.error('WebSocket error', e)
      alert('Impossible de se connecter au serveur de signalisation')
      return
    }

    ws.onopen = function () {
      console.log('Signaling WS open')
    }

    ws.onmessage = function (evt) {
      var data = null
      try { data = JSON.parse(evt.data) } catch (e) { return }

      if (!data || !data.type) return

      switch (data.type) {
        case 'registered':
          console.log('Registered as', data.id)
          break

        case 'offer':
          // remote offer from display
          handleRemoteOffer(data.offer, data.from)
          break

        case 'answer':
          handleRemoteAnswer(data.answer)
          break

        case 'ice':
          if (data.candidate) {
            try { peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate)) } catch (e) { }
          }
          break
      }
    }

    ws.onerror = function (err) {
      console.error('Signaling WS error', err)
    }
  }

  // Create RTCPeerConnection
  var peerConnection = null

  function createPeerConnection() {
    var pcConfig = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }
    peerConnection = new RTCPeerConnection(pcConfig)

    peerConnection.onicecandidate = function (evt) {
      if (evt.candidate && ws && ws.readyState === 1) {
        // include target if we have it
        ws.send(JSON.stringify({ type: 'ice', candidate: evt.candidate }))
      }
    }

    peerConnection.ondatachannel = function (evt) {
      dataChannel = evt.channel
      setupDataChannel()
    }
  }

  function setupDataChannel() {
    if (!dataChannel) return
    dataChannel.onopen = function () {
      console.log('DataChannel open')
    }
    dataChannel.onmessage = function (evt) {
      // control does not expect messages from display currently
      console.log('DC msg', evt.data)
    }
  }

  function handleRemoteOffer(offer, from) {
    isInitiator = false
    createPeerConnection()
    peerConnection.setRemoteDescription(new RTCSessionDescription(offer)).then(function () {
      return peerConnection.createAnswer()
    }).then(function (answer) {
      return peerConnection.setLocalDescription(answer)
    }).then(function () {
      if (ws && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'answer', answer: peerConnection.localDescription }))
      }
    })
  }

  function handleRemoteAnswer(answer) {
    if (!peerConnection) return
    peerConnection.setRemoteDescription(new RTCSessionDescription(answer))
  }

  function connectToDisplay() {
    var targetId = peerIdInput.value.trim()

    if (!targetId) {
      alert('Veuillez entrer un ID de display (format: display:<id>)')
      return
    }

    if (!ws || ws.readyState !== 1) {
      alert('Serveur de signalisation non connecté')
      return
    }

    // Start as initiator
    isInitiator = true
    createPeerConnection()
    dataChannel = peerConnection.createDataChannel('leds')
    setupDataChannel()

    peerConnection.createOffer().then(function (offer) {
      return peerConnection.setLocalDescription(offer)
    }).then(function () {
      // send offer with target id
      ws.send(JSON.stringify({ type: 'offer', offer: peerConnection.localDescription, to: targetId }))

      connectionIndicator.className = 'connected'
      connectBtn.textContent = 'En attente...'
      connectBtn.disabled = true
    }).catch(function (err) {
      console.error('Offer error', err)
    })
  }

  // Note: connectToDisplay defined above for native WebRTC

  // Envoyer une commande
  function sendCommand(data) {
    var payload = JSON.stringify(data)
    if (dataChannel && dataChannel.readyState === 'open') {
      dataChannel.send(payload)
    } else if (ws && ws.readyState === 1) {
      // fallback: send through signaling server to target if any
      ws.send(JSON.stringify({ type: 'relay', data: data }))
    }
  }

  // Créer l'aperçu
  function createPreview() {
    previewMatrix.innerHTML = ""
    matrixState = {}

    var screenRatio = 4 / 3 // Ratio par défaut
    var cols = Math.round(screenRatio * density)
    var rows = density

    for (var i = 0; i < rows; i++) {
      var row = document.createElement("div")
      row.className = "preview-row"

      for (var j = 0; j < cols; j++) {
        var pixel = document.createElement("div")
        pixel.className = "preview-pixel"

        var name = String.fromCharCode(65 + i) + (j + 1)
        pixel.dataset.name = name
        matrixState[name] = { element: pixel, on: false, color: "#1a1a1a" }
        ;((pixelName) => {
          pixel.addEventListener("click", () => {
            togglePixel(pixelName)
          })
        })(name)

        row.appendChild(pixel)
      }

      previewMatrix.appendChild(row)
    }
  }

  // Basculer un pixel
  function togglePixel(name) {
    var pixel = matrixState[name]

    if (pixel.on) {
      pixel.on = false
      pixel.element.style.backgroundColor = "#222"
      pixel.element.classList.remove("on")
      sendCommand({ type: "ledOff", name: name })
    } else {
      pixel.on = true
      pixel.color = currentColor
      pixel.element.style.backgroundColor = currentColor
      pixel.element.style.color = currentColor
      pixel.element.classList.add("on")
      sendCommand({ type: "ledOn", name: name, color: currentColor })
    }
  }

  // Remplir la matrice
  function fillMatrix() {
    Object.keys(matrixState).forEach((name) => {
      var pixel = matrixState[name]
      pixel.on = true
      pixel.color = currentColor
      pixel.element.style.backgroundColor = currentColor
      pixel.element.style.color = currentColor
      pixel.element.classList.add("on")
    })

    sendCommand({ type: "fillMatrix", color: currentColor })
  }

  // Effacer la matrice
  function clearMatrix() {
    Object.keys(matrixState).forEach((name) => {
      var pixel = matrixState[name]
      pixel.on = false
      pixel.element.style.backgroundColor = "#222"
      pixel.element.classList.remove("on")
    })

    sendCommand({ type: "clearMatrix" })
  }

  // Traiter l'image
  function processImage(file) {
    var reader = new FileReader()

    reader.onload = (e) => {
      var img = new Image()

      img.onload = () => {
        var canvas = document.createElement("canvas")
        var screenRatio = 4 / 3
        var cols = Math.round(screenRatio * density)
        var rows = density

        canvas.width = cols
        canvas.height = rows

        var ctx = canvas.getContext("2d")
        ctx.drawImage(img, 0, 0, cols, rows)

        var imageData = ctx.getImageData(0, 0, cols, rows)
        var pixels = imageData.data
        var newMatrix = {}

        for (var i = 0; i < rows; i++) {
          for (var j = 0; j < cols; j++) {
            var index = (i * cols + j) * 4
            var r = pixels[index]
            var g = pixels[index + 1]
            var b = pixels[index + 2]
            var brightness = (r + g + b) / 3

            if (brightness > 50) {
              var color =
                "#" +
                ("0" + r.toString(16)).slice(-2) +
                ("0" + g.toString(16)).slice(-2) +
                ("0" + b.toString(16)).slice(-2)

              var name = String.fromCharCode(65 + i) + (j + 1)
              newMatrix[name] = color

              if (matrixState[name]) {
                matrixState[name].on = true
                matrixState[name].color = color
                matrixState[name].element.style.backgroundColor = color
                matrixState[name].element.style.color = color
                matrixState[name].element.classList.add("on")
              }
            }
          }
        }

        sendCommand({ type: "imageData", matrix: newMatrix })
      }

      img.src = e.target.result
    }

    reader.readAsDataURL(file)
  }

  // Événements
  connectBtn.addEventListener('click', connectToDisplay)

  densitySlider.addEventListener("input", function () {
    density = Number.parseInt(this.value)
    densityValue.textContent = density
    createPreview()
    sendCommand({ type: "setPixelDensity", density: density })
  })

  colorPicker.addEventListener("input", function () {
    currentColor = this.value
  })

  fillBtn.addEventListener("click", fillMatrix)
  clearBtn.addEventListener("click", clearMatrix)

  imageInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      processImage(e.target.files[0])
    }
  })

  // Initialisation
  initSignaling()
  createPreview()
})()
