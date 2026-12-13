package com.finsen.store.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "purchase_order_items")
public class PurchaseOrderItem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "po_id", nullable = false)
    @JsonIgnore
    private PurchaseOrder purchaseOrder;

    @Column(nullable = false)
    private String materialName;

    @Column(length = 1000)
    private String materialDetails;

    private String unit = "Nos";

    private Double orderedQuantity = 0.0;

    private Double receivedQuantity = 0.0;

    private boolean received = false;

    private LocalDateTime receivedAt;

    private int sortOrder = 0;

    public PurchaseOrderItem() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public PurchaseOrder getPurchaseOrder() { return purchaseOrder; }
    public void setPurchaseOrder(PurchaseOrder purchaseOrder) { this.purchaseOrder = purchaseOrder; }

    public String getMaterialName() { return materialName; }
    public void setMaterialName(String materialName) { this.materialName = materialName; }

    public String getMaterialDetails() { return materialDetails; }
    public void setMaterialDetails(String materialDetails) { this.materialDetails = materialDetails; }

    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }

    public Double getOrderedQuantity() { return orderedQuantity; }
    public void setOrderedQuantity(Double orderedQuantity) { this.orderedQuantity = orderedQuantity; }

    public Double getReceivedQuantity() { return receivedQuantity; }
    public void setReceivedQuantity(Double receivedQuantity) { this.receivedQuantity = receivedQuantity; }

    public boolean isReceived() { return received; }
    public void setReceived(boolean received) { this.received = received; }

    public LocalDateTime getReceivedAt() { return receivedAt; }
    public void setReceivedAt(LocalDateTime receivedAt) { this.receivedAt = receivedAt; }

    public int getSortOrder() { return sortOrder; }
    public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }

    @Transient
    public double getPendingQuantity() {
        double ord = orderedQuantity != null ? orderedQuantity : 0.0;
        double rec = receivedQuantity != null ? receivedQuantity : 0.0;
        return Math.max(0.0, ord - rec);
    }
}
