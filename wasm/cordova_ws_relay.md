# BB2 netplay: transports per release target

Lobby server is ws-only (no TLS). https pages (Perchance, GitHub Pages) cannot use ws directly (mixed content).
Fix: thin wss relay forwarding byte-for-byte to the lobby. BBNet prefers the relay on https pages and falls back ws<->wss once.

## Cordova APK (file WebView): direct ws works, needs cleartext permission

Option 1 blanket (simplest):
<preference name="AndroidUsesCleartextTraffic" value="true" />

Option 2 scoped (better): res/xml/network_security_config.xml
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="true">netplay.retcomm.net</domain>
  </domain-config>
</network-security-config>
with in config.xml:
<edit-config file="AndroidManifest.xml" target="/manifest/application" mode="merge">
  <application android:networkSecurityConfig="@xml/network_security_config" />
</edit-config>

With the wss relay URL configured, no cleartext flag is needed at all.

## Other targets
- Perchance page and GitHub Pages: set the Relay field to the wss relay URL. Direct ws stays for the dist zip (file and localhost) and the APK.