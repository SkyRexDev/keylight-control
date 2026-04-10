const { resolve } = require('path')

const { QMainWindow, QWidget, QApplication, QBoxLayout, Direction, QIcon, QSystemTrayIcon, QMenu, QAction, WindowType, QSystemTrayIconActivationReason, QScrollArea, QPushButton, ButtonRole, QMessageBox } = require("@nodegui/nodegui");

const axios = require('axios')
const open = require('open')
const { spawn } = require('child_process')

const KeyLight = require('./keylight')
const version = require('../package.json').version;
const appIcon = new QIcon(resolve(__dirname, 'assets/app_icon.png'))

var keyLights = []
var deviceViewLayout = null
var deviceView = null
var healthCheckInterval = null


function checkVersion() {
  axios.get('https://api.github.com/repos/SkyRexDev/keylight-control/releases/latest').then(response => {
    const latestVersion = response.data.tag_name.replace('v', '').split('.')
    const currentVersion = version.split('.')

    for (let [value, index] of currentVersion.entries()) {
      if (value < latestVersion[index]) {
        const messageBox = new QMessageBox()

        messageBox.setWindowTitle('Software Update')

        messageBox.setWindowIcon(appIcon)

        messageBox.setText('A new version of Keylight Controller is avaliable!')
        messageBox.setInformativeText(`Key Controller ${response.data.tag_name.replace('v', '')} is now avaliable—you have ${version.replace('v')}. Would you like to download it now?`)


        const downloadButton = new QPushButton()
        downloadButton.setText('Download Now')
        downloadButton.addEventListener('clicked', () => {
          open('https://github.com/SkyRexDev/keylight-control/releases/latest')
        })

        messageBox.addButton(downloadButton, ButtonRole.AcceptRole)

        const cancelButton = new QPushButton()
        cancelButton.setText('Remind me Later')

        messageBox.addButton(cancelButton, ButtonRole.RejectRole)

        messageBox.exec()
        break;
      }
    }
  }).catch()
}


// Add a discovered device to the UI
function addDevice(name, ip) {
  // Check if device already exists
  if (keyLights.find(kl => kl.ip === ip)) return

  console.log(`[Discovery] Found: ${name} at ${ip}`)

  var keyLight = new KeyLight(ip, name)
  if (deviceViewLayout) {
    // Insert widget before the stretch (at index = current widget count)
    deviceViewLayout.insertWidget(keyLights.length, keyLight.widget)
    keyLight.widget.show()
    if (deviceView) {
      deviceView.update()
    }
  }
  keyLights.push(keyLight)
}

// Remove a device from the UI
function removeDevice(name) {
  const index = keyLights.findIndex(kl => kl.name === name)
  if (index === -1) return

  console.log(`[Discovery] Lost: ${name}`)

  const keyLight = keyLights[index]
  if (deviceViewLayout) {
    deviceViewLayout.removeWidget(keyLight.widget)
    keyLight.widget.close()
    if (deviceView) {
      deviceView.update()
    }
  }
  keyLights.splice(index, 1)
}

// Health check to detect disconnected devices
function startHealthCheck() {
  console.log('[Health] Starting health check (every 10 seconds)...')

  healthCheckInterval = setInterval(async () => {
    if (keyLights.length === 0) {
      return
    }

    console.log(`[Health] Checking ${keyLights.length} device(s)...`)

    for (const keyLight of [...keyLights]) {
      try {
        console.log(`[Health] Pinging ${keyLight.name} at ${keyLight.ip}...`)
        await axios.get(`http://${keyLight.ip}:9123/elgato/lights`, {
          timeout: 3000
        })
        console.log(`[Health] ${keyLight.name} is alive`)
      } catch (err) {
        console.log(`[Health] ${keyLight.name} not responding (${err.code || err.message}), removing...`)
        removeDevice(keyLight.name)
      }
    }
  }, 10000) // Check every 10 seconds
}

// Parse avahi-browse output line (parseable format with -p flag)
// Format: =;interface;protocol;name;type;domain;hostname;address;port;txt (added)
// Format: -;interface;protocol;name;type;domain (removed)
function parseAvahiLine(line) {
  const parts = line.split(';')
  if (parts.length < 6) return null

  const protocol = parts[2]  // IPv4 or IPv6
  if (protocol !== 'IPv4') return null  // Only use IPv4

  if (parts[0] === '=') {
    // Device added
    if (parts.length < 9) return null
    return {
      action: 'add',
      name: parts[3].replace(/\\032/g, ' '),  // Unescape spaces
      ip: parts[7],
      port: parseInt(parts[8], 10)
    }
  } else if (parts[0] === '-') {
    // Device removed - we need to match by name since IP is not in this message
    return {
      action: 'remove',
      name: parts[3].replace(/\\032/g, ' ')
    }
  }

  return null
}

// Keep avahi-browse running continuously in the background
let avahiProcess = null

// Function to start device discovery using avahi-browse in continuous mode
function startDeviceDiscovery() {
  console.log('[Discovery] Starting continuous avahi-browse listener...')

  // Run avahi-browse without -t flag to keep it running
  // -p: parseable output, -r: resolve
  avahiProcess = spawn('avahi-browse', ['-rp', '_elg._tcp'], {
    stdio: ['ignore', 'pipe', 'pipe']
  })

  // Process output line by line as it arrives
  let buffer = ''
  avahiProcess.stdout.on('data', (data) => {
    buffer += data.toString()
    const lines = buffer.split('\n')

    // The last element in the array is potentially an incomplete line.
    // We pop it from the array and store it back in the buffer to be
    // prepended to the next chunk of data.
    buffer = lines.pop() || ''

    // Process complete lines
    for (const line of lines) {
      const event = parseAvahiLine(line)
      if (event) {
        if (event.action === 'add') {
          addDevice(event.name, event.ip)
        } else if (event.action === 'remove') {
          removeDevice(event.name)
        }
      }
    }
  })

  avahiProcess.stderr.on('data', (data) => {
    console.error('[avahi] Error:', data.toString().trim())
  })

  avahiProcess.on('close', (code) => {
    console.error(`[avahi] Process exited with code ${code}`)
  })

  avahiProcess.on('error', (err) => {
    console.error('[avahi] Failed to start:', err.message)
    console.error('[avahi] Make sure avahi-utils is installed: sudo apt install avahi-utils')
  })

  console.log('[Discovery] Listening for Elgato Keylights...')
}


function createTrayIcon() {
  const icon = new QIcon(resolve(__dirname, 'assets/bulb.png'))
  icon.setIsMask(true)
  const tray = new QSystemTrayIcon()
  const menu = new QMenu()

  tray.setIcon(icon)

  tray.addEventListener('activated', (activationReason) => {
    if (process.platform === 'linux' || activationReason === QSystemTrayIconActivationReason.DoubleClick) {
      keyLights.forEach(keyLight => keyLight.getLightInfo())
      if (global.win.isVisible()) {
        global.win.activateWindow()
      } else {
        global.win.show()
      }
    }
  })

  tray.setContextMenu(menu)

  const infoAction = new QAction()
  infoAction.setText(`Keylight Controller v${version}`)

  infoAction.setEnabled(false)

  menu.addAction(infoAction)

  const seperator = new QAction()
  seperator.setSeparator(true)

  menu.addAction(seperator)

  const toggleAction = new QAction()
  toggleAction.setText('Show Window')

  toggleAction.addEventListener('triggered', () => {
    if (global.win.isVisible()) {
      global.win.activateWindow()
    } else {
      global.win.show()
    }
  })

  menu.addAction(toggleAction)

  const quitAction = new QAction()
  quitAction.setText('Quit')

  quitAction.addEventListener('triggered', () => {
    if (avahiProcess) {
      avahiProcess.kill()
    }
    if (healthCheckInterval) {
      clearInterval(healthCheckInterval)
    }
    global.app.quit()
  })

  menu.addAction(quitAction)


  tray.show()

  global.tray = tray
}


function createMainWindow() {
  const win = new QMainWindow()

  win.setWindowTitle('Keylight Control')
  win.setFixedSize(400, 200)
  win.setInlineStyle(`background-image: url(${resolve(__dirname, 'assets/bg.png')});`)

  const scrollArea = new QScrollArea()
  scrollArea.setInlineStyle('flex: 1;')
  scrollArea.setInlineStyle('background-color: rgba(0,0,0,0);')
  scrollArea.setWidgetResizable(true)

  const view = new QWidget();
  const viewLayout = new QBoxLayout(Direction.TopToBottom);
  view.setLayout(viewLayout);
  view.setInlineStyle(`background-color: rgba(0,0,0,0);`)

  // Add stretch at the end to prevent widgets from expanding
  viewLayout.addStretch(1)

  // Store layout and view globally for device discovery
  deviceViewLayout = viewLayout
  deviceView = view

  scrollArea.setWidget(view)

  win.setCentralWidget(scrollArea)

  win.setWindowFlag(WindowType.WindowMinimizeButtonHint, false)
  win.setWindowIcon(appIcon)

  global.win = win
  win.show()  // Show window automatically on startup
}


function main() {
  global.app = QApplication.instance()
  global.app.setQuitOnLastWindowClosed(false)

  checkVersion()

  createTrayIcon()
  createMainWindow()

  // Start device discovery after window is created
  startDeviceDiscovery()

  // Start health check to detect disconnected devices
  startHealthCheck()
}


main()
