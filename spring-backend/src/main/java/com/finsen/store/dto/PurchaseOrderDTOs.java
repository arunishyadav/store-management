package com.finsen.store.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public class PurchaseOrderDTOs {

    public record POItemInput(
        UUID id,
        String materialName,
        String materialDetails,
        String unit,
        Double orderedQuantity,
        Double receivedQuantity,
        Boolean received
    ) {}

    public record CreatePORequest(
        String poNumber,
        LocalDate poDate,
        String vendorName,
        String vendorContact,
        String stateName,
        String siteName,
        UUID locationId,
        String generalRemarks,
        String initialStatus,
        List<POItemInput> items
    ) {}

    public record TrackingItemUpdate(
        UUID itemId,
        Double receivedQuantity,
        Boolean received
    ) {}

    public record TrackingUpdateRequest(
        String status,
        String locationReached,
        String etaText,
        String remarks,
        List<TrackingItemUpdate> itemUpdates
    ) {}

    public record ReceiveRequest(
        UUID itemId,
        Double receivedQuantity,
        Boolean received,
        Boolean markAllReceived,
        String remarks
    ) {}

    public record MaterialSummaryRow(
        String stateName,
        String siteName,
        String materialName,
        String unit,
        double orderedQty,
        double receivedQty,
        double pendingQty,
        String latestStatus,
        String currentLocation,
        String etaText,
        String lastPoNumber
    ) {}

    public record SiteSummaryRow(
        String stateName,
        String siteName,
        int totalPOs,
        int pendingPOs,
        int receivedPOs,
        double totalOrderedQty,
        double totalReceivedQty,
        double totalPendingQty,
        List<MaterialSummaryRow> materials
    ) {}

    public record POSummaryResponse(
        int totalPOs,
        int pendingPOs,
        int inTransitPOs,
        int receivedPOs,
        double totalOrderedQty,
        double totalReceivedQty,
        double totalPendingQty,
        int totalOrderedItems,
        int totalReceivedItems,
        int totalPendingItems,
        List<SiteSummaryRow> siteSummaries,
        List<MaterialSummaryRow> materialSummaries
    ) {}

    public record NotificationDTO(
        UUID id,
        UUID poId,
        String poNumber,
        UUID locationId,
        String stateName,
        String siteName,
        String audience,
        String title,
        String message,
        boolean unread,
        LocalDateTime createdAt
    ) {}

    public record NotificationListResponse(
        long unreadCount,
        List<NotificationDTO> notifications
    ) {}
}
