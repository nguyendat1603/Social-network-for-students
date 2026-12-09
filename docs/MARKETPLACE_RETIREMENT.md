# Marketplace/Housing — Retirement ở tầng ứng dụng

Được loại khỏi sản phẩm theo [PROJECT_SPEC](PROJECT_SPEC.md), preparation 09/12/2026. Không là hoãn triển khai hoặc module tùy chọn.

## Đã thay đổi

- Gỡ FE pages/components/service/types riêng và active route/nav; `/marketplace/*` hiển thị thông báo ngừng hỗ trợ, không gọi listing API. Giữ shared CSS/UI.
- BE gỡ isolated marketplace implementation/mount, giữ prefix tombstone trả envelope `410 FEATURE_RETIRED` cho mọi operation; không query listing.
- Không còn caller/rule phát mới `MARKETPLACE_FREE_GIVEAWAY`; nhãn ledger cũ vẫn hiển thị.
- Report legacy mới hoặc SCAM_HOUSING mới bị 410; action listing mới 410, auto-mod legacy no-op. Legacy report chỉ được dismiss/archive, append `ARCHIVE_LEGACY_REPORT`, không restore/delete listing/đổi điểm.
- Queue/history types/filter legacy còn để truy cập lịch sử, không quảng bá feature; settings SCAM_HOUSING không cho sửa.
- Trước gỡ lối liên hệ chợ, thêm nút “Nhắn tin học tập” ở group member list qua `StartDirectMessageButton → communicationService.startDirectConversation`. Không tự nhắn chính mình, không mở ở demo/unverified.

## Giữ nguyên

DM/group chat/participants/messages, notifications và read-state, content_reports/moderation_actions/karma_ledger, identity/catalog, common components/style và mọi dữ liệu thật.

**Không sửa hoặc thực thi SQL.** SQL06 vẫn giữ ba bảng marketplace_items/marketplace_item_images/housing_listings, bảy enum, sáu index explicit, hai trigger và RLS declarations. Users/courses/shared updated_at và notification/conversation enums giữ nguyên. Reports/ledger/notification reference đa hình không tự cleanup; DIRECT chat không có listing_id, tuyệt đối không xóa theo suy đoán nguồn chợ.

## Future decommission (không thực hiện trong preparation)

Chỉ khi owner duyệt riêng: inventory actual DB dependencies/grants/storage + retention; backup/export/archive, diễn tập restore trên staging; migration versioned kèm rollback và compatibility window; approval xóa production. Không DROP CASCADE rộng, không trừ lại historical points, không xóa conversations/history. Giữ schema cũ không cản release năm module.

Các lỗi moderation query/restore/delete học thuật, auth/status/privacy/chat history đã có từ trước **không sửa trong retirement**, xem backlog Dev 1/Dev 2 trong IMPLEMENTATION_STATUS.
