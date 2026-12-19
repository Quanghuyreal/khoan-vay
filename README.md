# Khoản vay

Trang theo dõi khoản vay ngân hàng. **Kho này chỉ có mã nguồn, không có số liệu.** Không đưa số liệu, file ngân hàng hay mã truy cập vào đây.

- Số liệu nằm ở kho riêng tư `<tên kho này>-du-lieu`, tệp `data.json`.
- Người xem tạo tài khoản và đăng nhập qua máy chủ `may-chu/worker.js` (Cloudflare Worker, D1). Tài khoản chỉ xem. Đáp án câu hỏi đặc biệt và mã GitHub chỉ đọc là secret trên Cloudflare, không ghi vào đây.
- Chủ kho đăng nhập bằng mã GitHub có quyền ghi để sửa.
- Sửa `core.js` thì mở lại `test.html`, phải báo 0 lỗi.
