วิธีติดตั้ง Cutscene Theater (ไม่ต้อง build)

วิธีที่ 1: Netlify Drop (ง่ายสุด)
 1. เข้า app.netlify.com/drop
 2. ลากโฟลเดอร์นี้ (ที่มี manifest.json อยู่ข้างใน) ไปวาง
 3. ได้ลิงก์ เช่น https://ชื่อ.netlify.app
 4. ใน Owlbear Rodeo: Profile -> Add Extension -> ใส่ https://ชื่อ.netlify.app/manifest.json

วิธีที่ 2: GitHub Pages
 1. สร้าง repo ใหม่ อัปโหลดไฟล์ทั้งหมดไว้ที่ราก (manifest.json ต้องอยู่ชั้นนอกสุด)
 2. Settings -> Pages -> Deploy from a branch -> main / root
 3. ใช้ https://ชื่อคุณ.github.io/ชื่อrepo/manifest.json

วิธีทดสอบ: เปิดลิงก์ manifest.json ในเบราว์เซอร์ ต้องเห็นข้อความ JSON
ถ้าเห็น 404 แปลว่าอัปโหลดผิดชั้นโฟลเดอร์
