# NovaZone Live Wheel

גלגל תלת־ממדי חי בתוך חלון Discord Activity, באמצעות WebGL. אין שימוש ב־GIF.
הכפתור בלוח פותח את הפעילות. רק בעל אפליקציית הבוט יכול לסובב.

## התקנה ב־GitHub וב־Render

1. חלצו את ה־ZIP והעלו את כל הקבצים שבתיקייה הראשית למאגר הקיים ב־GitHub. אשרו Commit changes.
2. ב־Render השתמשו ב־`npm install` כ־Build Command וב־`npm start` כ־Start Command.
3. השאירו את `DISCORD_TOKEN` הקיים. הוסיפו ב־Environment את `DISCORD_CLIENT_SECRET` מתוך OAuth2 של אותה אפליקציה ב־Discord Developer Portal. אין לפרסם את הסוד ב־GitHub או בצ׳אט.
4. ב־Developer Portal פתחו Activities → URL Mappings והוסיפו Prefix של `/` עם Target של כתובת שירות Render שלכם, בלי `https://`. לדוגמה `discord-wheel.onrender.com` אם זו כתובת השירות שלכם.
5. הפעילו Activities → Settings → Enable Activities ושמרו. לפיתוח פרטי ייתכן שתצטרכו להפעיל Developer Mode בחשבון Discord.
6. בצעו Deploy ב־Render. בדיסקורד הפעילו `/wheel-panel` לפרסום הלוח או `/wheel-live` לפתיחת הגלגל.

הבוט מזהה את בעל האפליקציה אוטומטית. אם האפליקציה שייכת לצוות ואתם צריכים בעלים אחר, אפשר להגדיר ב־Render את `WHEEL_OWNER_ID` כמזהה המשתמש שלכם.

## שימוש

בחרו פרסים או חברי השרת בחלון הפעילות. להצגת חברים נדרשת האפשרות Server Members Intent בהגדרות הבוט ב־Developer Portal. הגלגל מציג שמות עד 48 משתתפים. מעבר לכך כולם נכללים בהגרלה והשמות אינם מוצגים על הפרוסות.

התוצאה מוצגת לאחר כשש שניות. אפשר להפעיל צליל בחלון. ההגרלה מוגבלת לסיבוב אחד ביום לפי שעון ישראל. מצב פרסים מציג שם פרס בלבד ואינו מעניק רולים או נקודות אוטומטית.

ב־Render החינמי נתוני הסיבובים עשויים להימחק בהפעלה מחדש או בפריסה חדשה. אפשר לפתוח `/activity` בכתובת השירות לתצוגה מקדימה בדפדפן. התצוגה בדפדפן היא הדגמה בלבד.
