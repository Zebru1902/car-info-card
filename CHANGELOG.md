# Changelog

## 0.5.0 – 2026-12-13

- New, optional: lock state at the top right ("Locked" / "Unlocked"), from a lock entity, a lock binary_sensor or a text sensor
- New, optional: age of the car data at the top right (e.g. "5 min ago", refreshed every minute; the exact time as tooltip), from a timestamp sensor or the time Home Assistant last received any sensor of the car
- The device scan finds both automatically; the charging cable lock, child lock, windows or boot are not taken as the car's lock

## 0.4.4 – 2026-11-17

- The card is in the default Marketplace (HACS) catalog
- README: installation leads with searching for "Car Info Card" in the Marketplace; the direct link and the manual steps remain as fallbacks

## 0.4.3 – 2026-11-14

- Time to full shows the remaining time and the clock time (e.g. "2 h 15 min · 16:45"), whether the integration reports a timestamp or a duration
- The charging state is no longer a standard value: it is already shown below the battery; older cards hide the duplicate
- README: charging tested with the built-in Škoda integration

## 0.4.2 – 2026-11-13

- README and Marketplace page: screenshot gallery with electric car, plug-in hybrid and combustion car
- README: test status updated (combustion car tested in a real Home Assistant)
- README and Marketplace page: section "Tested with" listing the integrations the card was tested with

## 0.4.1 – 2026-11-13

- README and Marketplace page: notice that the card is developed with AI assistance

## 0.4.0 – 2026-11-13

- Combustion cars: fuel gauge in the battery style with a fuel pump instead of the bolt; no charging status
- Plug-in hybrids: battery plus a slim fuel bar and the fuel level below the battery level
- New option `drive` (`electric`, `combustion`, `hybrid`), detected automatically from the entities
- New entity `entities.fuel`; fuel levels in litres or gallons need `fuel_capacity` (tank size)
- Device scan and standard values per drive: fuel range, total range, next service, oil level, outside temperature
- Switching to another device clears main fields that the new device cannot fill

## 0.3.0 – 2026-11-13

- Editor scans the selected device and activates every standard value it offers (odometer, range, charging power, time to full, charging state, charging type, target temperature); new cards start the same way
- Editor: list "More sensors of this device" to add any other sensor with one tick
- Detection knows more terms used by other vehicle integrations (⚠️ only tested with example data and one real integration)
- Charging state can also be an on/off sensor (`binary_sensor`, "on" = charging)

## 0.2.2 – 2026-11-13

- New cards start with the device that looks like a car (battery level plus odometer or range) and its main entities, instead of the first battery sensor in the system (e.g. of a robot vacuum)
- Selecting a device in the editor also replaces entities of other devices in the main fields and standard values; empty fields are filled as before
- Values are arranged by meaning: general values (odometer, range, target temperature) on the left, charging values on the right; other values fill up the shorter side
- Editor: ⇄ moves a value to the other side (option `position: left | right`)
- Narrow cards: both value columns start at the top

## 0.2.1 – 2026-11-12

- The card explains when the battery level entity is missing or does not report a number (e.g. when the charging state was selected by mistake)
- Value labels without an own name leave out the device name ("Odometer" instead of "My car Odometer")
- Editor: selecting a device fills empty entity fields (battery level, charging power, charging state) automatically
- Editor: standard values (odometer, range, charging power, time to full, charging state, charging type, target temperature) can be added by ticking a box; the matching entity of the device is filled in
- Formula race car: battery centred

## 0.2.0 – 2026-11-11

- First published version
- Battery with 5 segments (red, orange, yellow, yellow-green, light green), all dark green when fully charged; empty part neutral grey
- Charging bolt in 4 levels by charging power
- 7 built-in vehicle drawings (SUV, sedan, hatchback, van, formula race car, tractor, vintage car), optional custom image
- Configurable values left and right of the car
- Card editor (entities, values, charging levels, colors); optional device selection filters the entity pickers
- Name and licence plate can be shown or hidden separately
- User interface in English and German, optional fixed `language`; translation files in `src/translations/` for contributions
