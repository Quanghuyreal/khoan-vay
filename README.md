# Khoản vay

Trang theo dõi khoản vay ngân hàng. **Kho này chỉ có mã nguồn, không có số liệu.** Không đưa số liệu, file ngân hàng hay mã truy cập vào đây.

- Số liệu nằm ở kho riêng tư `<tên kho này>-du-lieu`, tệp `data.json`.
- Mọi người tạo tài khoản bằng username và pass công ty; đăng nhập trên máy lạ cần pass một lần, máy quen chỉ cần username, qua máy chủ `may-chu/worker.js` (Cloudflare Worker, D1). Tài khoản nào cũng xem và sửa được. Pass công ty và mã GitHub là secret trên Cloudflare, không ghi vào đây.
- Chủ kho đăng nhập bằng mã GitHub có quyền ghi, thêm quyền khóa và xóa tài khoản.
- Sửa `core.js` thì mở lại `test.html`, phải báo 0 lỗi.
