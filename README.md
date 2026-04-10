# Keylight Controller

This is a desktop application to control Elgato Keylights.

## Why?

As you may very well be aware, there are already desktop applications for Elgato Keylights, however like most Elgato/Corsair software there are not Linux alternatives, and since I daily drive linux, not having a way to control the lights via my desktop can be quite annoying. So I created this to solve my inconvience.

## System Requirements

This application requires Avahi for mDNS device discovery. Most Linux distributions include Avahi by default, but you may need to install the utils package:

**Debian/Ubuntu:**

```bash
sudo apt install avahi-daemon avahi-utils
```

**Fedora/RHEL:**

```bash
sudo dnf install avahi avahi-tools
```

**Arch Linux:**

```bash
sudo pacman -S avahi
```

Make sure the Avahi daemon is running:

```bash
systemctl status avahi-daemon
```

## Installation/Run

At this time the application is distrubuted via an [AppImage](https://appimage.org/) for maximum distro compatiblity so make sure you have AppImage installed/configured before hand (Most distros have AppImage installed by default). I am working on adding distro specific releases (deb/rpm) in the future.

To download head [here](https://github.com/SkyRexDev/keylight-control/releases/latest) and download the `Keylight_Controller-x86_64.AppImage` file.
