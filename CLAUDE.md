# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Keylight Control is a cross-platform desktop application for controlling Elgato Keylight devices. Built with NodeGUI (Qt bindings for Node.js), it provides a GUI alternative to Elgato's official software for Linux and macOS users.

## Build Commands

```bash
yarn start          # Run app in development mode (webpack + qode)
yarn debug          # Run with Node.js inspector for debugging
yarn build          # Production build (webpack + nodegui-packer)
yarn webpack        # Run webpack only
```

## System Dependencies (Linux)

Required for building native modules:
```bash
sudo apt install pkg-config build-essential mesa-common-dev libglu1-mesa-dev cmake libxkbcommon-dev libxkbcommon-x11-dev
```

## Architecture

The application consists of two core source files:

**src/index.js** - Main entry point

- Creates Qt window with system tray integration
- Uses Bonjour for mDNS discovery of Keylight devices on the network
- Auto-discovers devices every 30 seconds
- Manages collection of KeyLight instances
- Implements GitHub API version checking

**src/keylight.js** - KeyLight device class

- Represents a single Elgato Keylight device
- Communicates via HTTP REST API on port 9123:
  - `GET /elgato/lights` - Fetch current state
  - `PUT /elgato/lights` - Update state (power, brightness, temperature)
- Creates device UI widget with power toggle, brightness slider, and color temperature slider
- Uses 50ms debouncing on slider changes to prevent excessive API calls

## Key Dependencies

- **@nodegui/nodegui** - Qt-based GUI framework
- **axios** - HTTP client for device communication
- **chroma-js** - Color temperature calculations
- **lodash** - Debounce utility for slider events

## System Dependencies

- **avahi-daemon** - mDNS responder daemon (usually pre-installed on Linux)
- **avahi-utils** - Provides `avahi-browse` command for device discovery

## mDNS Discovery

The app uses Avahi (via `avahi-browse`) to discover Keylight devices on the local network.

**Why Avahi instead of a JavaScript library?**

Elgato Keylights have a quirk: they only respond to mDNS queries from the official Elgato Control Center app, ignoring standard mDNS queries from libraries like `multicast-dns` or `bonjour-service`. However, Avahi's passive listening mode can detect Keylights when they respond to other devices on the network (like the mobile app).

**Implementation:**

- Spawns `avahi-browse -rp _elg._tcp` in continuous mode
- Listens passively for mDNS responses on the network
- Parses output in real-time to add discovered devices to the UI
- Service type: `_elg._tcp.local`

**Troubleshooting discovery issues:**

- Verify Avahi can see Keylights:

  ```bash
  avahi-browse -at | grep elg
  ```

- Ensure `avahi-daemon` is running:

  ```bash
  systemctl status avahi-daemon
  ```

- Install required packages:
  - Debian/Ubuntu: `sudo apt install avahi-daemon avahi-utils`
  - Fedora/RHEL: `sudo dnf install avahi avahi-tools`
  - Arch: `sudo pacman -S avahi`

## Release Process

Releases are automated via GitHub Actions. Push a git tag matching `v*` (e.g., `v0.1.18`) to trigger builds for Linux (AppImage) and macOS (.app bundle).
