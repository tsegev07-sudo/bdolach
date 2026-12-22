Bdolach (בד"ח סופה) - FINAL app files (2026-12-22)
=================================================
The same text in Hebrew: 0-קרא-אותי.txt

1-tablet
   bdolach.apk - the tablet app.
   1. Connect the tablet to the computer by USB; on the tablet choose "File transfer".
   2. Copy bdolach.apk into the tablet's Download folder.
   3. On the tablet open Files (on Samsung: My Files), go to Download and tap bdolach.apk.
   4. If asked, allow installing from this source, then tap Install.
   5. The app appears with its icon. No browser or internet needed.
   Update: install the new apk the same way; it replaces the old one and keeps the ticks.

2-computer (the closed-network computer; needs Node.js and Chrome or Edge)
   index.html         - the app.
   install-desktop.js - puts the app on the desktop and in the Start menu.
   1. Copy both files into one folder.
   2. Type cmd in the folder's address bar and press Enter.
   3. Type:  node install-desktop.js  and press Enter.
   4. The icon appears on the desktop and in the Start menu; it opens in its own window.
   Update: put the new index.html in the same folder and run  node install-desktop.js  again.
   Remove: delete both icons (desktop and Start menu) and the folder %LOCALAPPDATA%\Bdolach

What may be carried into the closed network (an APK, an HTML or JS file) is for
your information-security rules to decide.
