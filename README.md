# Photo frame

web/       upload page + /api/latest, hosted on Vercel
firmware/  photo_frame.ino, flash with Arduino IDE

## Host the web app (needs Node.js from nodejs.org)
1. In Terminal: cd into the web folder, then run: npx vercel
   Log in and accept the defaults.
2. On vercel.com, open the project > Storage > create a Blob store.
   Choose PUBLIC access (cannot be changed later) and connect it to the project.
3. Project Settings > Environment Variables: add UPLOAD_PASSWORD.
4. In Terminal: npx vercel --prod
5. Open the production URL it prints and upload a photo.

## Flash the board
In photo_frame.ino set IMAGE_URL to https://YOUR-PRODUCTION-URL/api/latest
