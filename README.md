# Star Chase בתוך Discord

## קבצים
העלו לשורש המאגר את bot.mjs, game.mjs, economy.mjs, activity-client.js, activity.html ו-package.json. אפשר להעלות גם את README.md ו-.gitignore.

## Render
Build Command: npm install
Start Command: npm start

השאירו DISCORD_TOKEN ו-DISCORD_CLIENT_SECRET במשתני הסביבה. הגדרת WHEEL_OWNER_ID למזהה המשתמש שלכם מבטיחה שרק אתם תוכלו להתחיל ולעצור. אל תעלו סודות ל-GitHub.

## Discord Developer Portal
הפעילו Activities ומפו את / לדומיין של שירות Render תחת URL Mappings. לדוגמה discord-wheel.onrender.com.
אחרי הפריסה הפעילו /star-chase בשרת. בעל הבוט לוחץ התחל משחק. כל מי שפותח את הפעילות באותו שרת משתתף באותו משחק. כל תפיסה מעניקה 5 נקודות, ואחרי שתי שניות מתחיל סבב חדש.
החנות והפרופיל זמינים בפקודות /stars-shop, /stars-profile ו-/stars-equip.

המשחק תלוי בחיבור ל-Render ובתמיכת Discord Activities. הנתונים המקומיים ב-Render Free עלולים להימחק בפריסה מחדש. לשמירה קבועה יש להשתמש באחסון מתמשך ולהגדיר STAR_DATA_PATH לנתיב שלו.
