package com.finsen.store.service;

import com.finsen.store.dto.PurchaseOrderDTOs.*;
import com.finsen.store.entity.*;
import com.finsen.store.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class PurchaseOrderService {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    @Autowired
    private PurchaseOrderRepository poRepository;

    @Autowired
    private POAttachmentRepository attachmentRepository;

    @Autowired
    private PONotificationRepository notificationRepository;

    @Autowired
    private LocationRepository locationRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${spring.mail.username:}")
    private String senderEmail;

    private LocalDateTime nowIst() {
        return LocalDateTime.now(IST);
    }

    private String norm(String s) {
        return s == null ? "" : s.trim().replaceAll("\\s+", " ");
    }

    private boolean matchesUserLocation(PurchaseOrder po, Location userLoc) {
        if (userLoc == null) return false;
        if (po.getLocationId() != null && userLoc.getId() != null && po.getLocationId().equals(userLoc.getId())) {
            return true;
        }
        String poState = norm(po.getStateName());
        String poSite = norm(po.getSiteName());
        String locState = norm(userLoc.getStateName());
        String locName = norm(userLoc.getName());
        String locSite = norm(userLoc.getSiteName());

        boolean stateOk = poState.equalsIgnoreCase(locState) || poState.equalsIgnoreCase(locName);
        boolean siteOk = poSite.equalsIgnoreCase(locSite);
        return stateOk && siteOk;
    }

    private boolean matchesNotificationLocation(PONotification n, Location userLoc) {
        if (userLoc == null) return false;
        if (n.getLocationId() != null && userLoc.getId() != null && n.getLocationId().equals(userLoc.getId())) {
            return true;
        }
        String nState = norm(n.getStateName());
        String nSite = norm(n.getSiteName());
        String locState = norm(userLoc.getStateName());
        String locName = norm(userLoc.getName());
        String locSite = norm(userLoc.getSiteName());

        boolean stateOk = nState.equalsIgnoreCase(locState) || nState.equalsIgnoreCase(locName);
        boolean siteOk = nSite.equalsIgnoreCase(locSite);
        return stateOk && siteOk;
    }

    private Location resolveLocation(UUID locationId, String stateName, String siteName) {
        if (locationId != null) {
            Location loc = locationRepository.findById(locationId).orElse(null);
            if (loc != null) return loc;
        }
        String cleanState = norm(stateName);
        String cleanSite = norm(siteName);
        if (cleanState.isEmpty()) return null;

        List<Location> allLocs = locationRepository.findAll();
        if (!cleanSite.isEmpty()) {
            Optional<Location> exact = allLocs.stream()
                .filter(l -> (norm(l.getStateName()).equalsIgnoreCase(cleanState) || norm(l.getName()).equalsIgnoreCase(cleanState))
                          && norm(l.getSiteName()).equalsIgnoreCase(cleanSite))
                .findFirst();
            if (exact.isPresent()) return exact.get();
        }
        return allLocs.stream()
            .filter(l -> norm(l.getStateName()).equalsIgnoreCase(cleanState) || norm(l.getName()).equalsIgnoreCase(cleanState))
            .findFirst()
            .orElse(null);
    }

    public List<PurchaseOrder> getPurchaseOrders(User currentUser, String stateName, String siteName, UUID locationId, String search, String status) {
        List<PurchaseOrder> all = poRepository.findAllByOrderByCreatedAtDesc();

        return all.stream()
            .filter(po -> {
                if (currentUser.getRole() != Role.SUPER_ADMIN) {
                    if (!matchesUserLocation(po, currentUser.getLocation())) {
                        return false;
                    }
                } else {
                    if (locationId != null) {
                        Location targetLoc = locationRepository.findById(locationId).orElse(null);
                        if (targetLoc != null && !matchesUserLocation(po, targetLoc)) {
                            return false;
                        }
                    }
                    if (stateName != null && !stateName.isBlank() && !"ALL".equalsIgnoreCase(stateName.trim())) {
                        if (!norm(po.getStateName()).equalsIgnoreCase(norm(stateName))) {
                            return false;
                        }
                    }
                    if (siteName != null && !siteName.isBlank() && !"ALL".equalsIgnoreCase(siteName.trim())) {
                        if (!norm(po.getSiteName()).equalsIgnoreCase(norm(siteName))) {
                            return false;
                        }
                    }
                }

                if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status.trim())) {
                    if ("PENDING".equalsIgnoreCase(status.trim())) {
                        if ("RECEIVED".equalsIgnoreCase(po.getStatus())) return false;
                    } else if (!status.trim().equalsIgnoreCase(po.getStatus())) {
                        return false;
                    }
                }

                if (search != null && !search.isBlank()) {
                    String q = search.trim().toLowerCase();
                    boolean hitPo = (po.getPoNumber() != null && po.getPoNumber().toLowerCase().contains(q))
                        || (po.getVendorName() != null && po.getVendorName().toLowerCase().contains(q))
                        || (po.getVendorContact() != null && po.getVendorContact().toLowerCase().contains(q))
                        || (po.getStateName() != null && po.getStateName().toLowerCase().contains(q))
                        || (po.getSiteName() != null && po.getSiteName().toLowerCase().contains(q))
                        || (po.getCurrentLocation() != null && po.getCurrentLocation().toLowerCase().contains(q))
                        || (po.getGeneralRemarks() != null && po.getGeneralRemarks().toLowerCase().contains(q));

                    boolean hitItem = po.getItems() != null && po.getItems().stream().anyMatch(item ->
                        (item.getMaterialName() != null && item.getMaterialName().toLowerCase().contains(q))
                        || (item.getMaterialDetails() != null && item.getMaterialDetails().toLowerCase().contains(q))
                    );

                    if (!hitPo && !hitItem) return false;
                }

                return true;
            })
            .collect(Collectors.toList());
    }

    public PurchaseOrder getPurchaseOrderById(UUID id, User currentUser) {
        PurchaseOrder po = poRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Purchase Order not found"));
        if (currentUser.getRole() != Role.SUPER_ADMIN && !matchesUserLocation(po, currentUser.getLocation())) {
            throw new SecurityException("Access denied: This PO belongs to another Site.");
        }
        return po;
    }

    public POSummaryResponse getSummary(User currentUser, String stateName, String siteName, UUID locationId, String search) {
        List<PurchaseOrder> pos = getPurchaseOrders(currentUser, stateName, siteName, locationId, search, null);

        int totalPOs = pos.size();
        int receivedPOs = (int) pos.stream().filter(p -> "RECEIVED".equalsIgnoreCase(p.getStatus())).count();
        int pendingPOs = totalPOs - receivedPOs;
        int inTransitPOs = (int) pos.stream().filter(p -> {
            String st = p.getStatus() != null ? p.getStatus().toUpperCase() : "";
            return st.equals("DISPATCHED") || st.equals("IN_TRANSIT") || st.equals("OUT_FOR_DELIVERY") || st.equals("PARTIALLY_RECEIVED");
        }).count();

        double totalOrderedQty = 0.0;
        double totalReceivedQty = 0.0;
        int totalOrderedItems = 0;
        int totalReceivedItems = 0;

        // Key: state||site -> list of POs
        Map<String, List<PurchaseOrder>> bySite = new LinkedHashMap<>();
        for (PurchaseOrder po : pos) {
            String st = norm(po.getStateName());
            String si = norm(po.getSiteName());
            String siteKey = st + "|||" + si;
            bySite.computeIfAbsent(siteKey, k -> new ArrayList<>()).add(po);

            if (po.getItems() != null) {
                for (PurchaseOrderItem item : po.getItems()) {
                    double ord = item.getOrderedQuantity() != null ? item.getOrderedQuantity() : 0.0;
                    double rec = item.getReceivedQuantity() != null ? item.getReceivedQuantity() : 0.0;
                    totalOrderedQty += ord;
                    totalReceivedQty += Math.min(ord > 0 ? ord : rec, rec);
                    totalOrderedItems++;
                    if (item.isReceived() || (ord > 0 && rec >= ord)) {
                        totalReceivedItems++;
                    }
                }
            }
        }

        double totalPendingQty = Math.max(0.0, totalOrderedQty - totalReceivedQty);
        int totalPendingItems = Math.max(0, totalOrderedItems - totalReceivedItems);

        List<SiteSummaryRow> siteSummaries = new ArrayList<>();
        List<MaterialSummaryRow> allMaterialSummaries = new ArrayList<>();

        for (Map.Entry<String, List<PurchaseOrder>> entry : bySite.entrySet()) {
            List<PurchaseOrder> sitePos = entry.getValue();
            String stName = sitePos.get(0).getStateName();
            String siName = sitePos.get(0).getSiteName();

            int sTotal = sitePos.size();
            int sRec = (int) sitePos.stream().filter(p -> "RECEIVED".equalsIgnoreCase(p.getStatus())).count();
            int sPend = sTotal - sRec;
            double sOrdQty = 0.0;
            double sRecQty = 0.0;

            // Aggregate materials per site by materialName + unit
            Map<String, List<PurchaseOrderItem>> matMap = new LinkedHashMap<>();
            Map<UUID, PurchaseOrder> itemToPo = new HashMap<>();

            for (PurchaseOrder po : sitePos) {
                if (po.getItems() == null) continue;
                for (PurchaseOrderItem item : po.getItems()) {
                    double ord = item.getOrderedQuantity() != null ? item.getOrderedQuantity() : 0.0;
                    double rec = item.getReceivedQuantity() != null ? item.getReceivedQuantity() : 0.0;
                    sOrdQty += ord;
                    sRecQty += Math.min(ord > 0 ? ord : rec, rec);

                    String mKey = norm(item.getMaterialName()).toLowerCase() + "|||" + norm(item.getUnit()).toLowerCase();
                    matMap.computeIfAbsent(mKey, k -> new ArrayList<>()).add(item);
                    itemToPo.put(item.getId(), po);
                }
            }

            List<MaterialSummaryRow> siteMaterials = new ArrayList<>();
            for (List<PurchaseOrderItem> group : matMap.values()) {
                PurchaseOrderItem first = group.get(0);
                double mOrd = 0.0;
                double mRec = 0.0;
                PurchaseOrder latestPendingPo = null;
                PurchaseOrder latestAnyPo = null;

                for (PurchaseOrderItem it : group) {
                    double ord = it.getOrderedQuantity() != null ? it.getOrderedQuantity() : 0.0;
                    double rec = it.getReceivedQuantity() != null ? it.getReceivedQuantity() : 0.0;
                    mOrd += ord;
                    mRec += Math.min(ord > 0 ? ord : rec, rec);
                    PurchaseOrder parentPo = itemToPo.get(it.getId());
                    if (parentPo != null) {
                        if (latestAnyPo == null) latestAnyPo = parentPo;
                        if (!it.isReceived() && !"RECEIVED".equalsIgnoreCase(parentPo.getStatus()) && latestPendingPo == null) {
                            latestPendingPo = parentPo;
                        }
                    }
                }
                PurchaseOrder refPo = latestPendingPo != null ? latestPendingPo : latestAnyPo;
                double mPend = Math.max(0.0, mOrd - mRec);
                String statusStr = mPend <= 0 && mOrd > 0 ? "RECEIVED" : (refPo != null ? refPo.getStatus() : "ORDER_PLACED");
                String locStr = refPo != null ? refPo.getCurrentLocation() : "";
                String etaStr = refPo != null ? refPo.getEtaText() : "";
                String poNumStr = refPo != null ? refPo.getPoNumber() : "";

                MaterialSummaryRow mRow = new MaterialSummaryRow(
                    stName, siName, first.getMaterialName(), first.getUnit(),
                    mOrd, mRec, mPend, statusStr, locStr, etaStr, poNumStr
                );
                siteMaterials.add(mRow);
                allMaterialSummaries.add(mRow);
            }

            siteSummaries.add(new SiteSummaryRow(
                stName, siName, sTotal, sPend, sRec, sOrdQty, sRecQty, Math.max(0.0, sOrdQty - sRecQty), siteMaterials
            ));
        }

        return new POSummaryResponse(
            totalPOs, pendingPOs, inTransitPOs, receivedPOs,
            totalOrderedQty, totalReceivedQty, totalPendingQty,
            totalOrderedItems, totalReceivedItems, totalPendingItems,
            siteSummaries, allMaterialSummaries
        );
    }

    @Transactional
    public PurchaseOrder createPO(CreatePORequest req, MultipartFile file, User currentUser) throws IOException {
        if (req.poNumber() == null || req.poNumber().isBlank()) {
            throw new IllegalArgumentException("PO Number is required.");
        }
        if (req.vendorName() == null || req.vendorName().isBlank()) {
            throw new IllegalArgumentException("Vendor Name is required.");
        }
        if (req.stateName() == null || req.stateName().isBlank() || req.siteName() == null || req.siteName().isBlank()) {
            throw new IllegalArgumentException("State and Site Name are required.");
        }

        LocalDateTime now = nowIst();
        PurchaseOrder po = new PurchaseOrder();
        po.setPoNumber(req.poNumber().trim());
        po.setPoDate(req.poDate() != null ? req.poDate() : LocalDate.now(IST));
        po.setVendorName(req.vendorName().trim());
        po.setVendorContact(req.vendorContact() != null ? req.vendorContact().trim() : "");
        po.setStateName(norm(req.stateName()));
        po.setSiteName(norm(req.siteName()));
        po.setGeneralRemarks(req.generalRemarks() != null ? req.generalRemarks().trim() : "");

        Location resolvedLoc = resolveLocation(req.locationId(), req.stateName(), req.siteName());
        if (resolvedLoc != null) {
            po.setLocationId(resolvedLoc.getId());
            if (resolvedLoc.getStateName() != null && !resolvedLoc.getStateName().isBlank()) {
                po.setStateName(resolvedLoc.getStateName());
            }
            if (req.siteName().isBlank() && resolvedLoc.getSiteName() != null) {
                po.setSiteName(resolvedLoc.getSiteName());
            }
        }

        String initialStatus = (req.initialStatus() != null && !req.initialStatus().isBlank())
            ? req.initialStatus().trim().toUpperCase()
            : "ORDER_PLACED";
        po.setStatus(initialStatus);
        po.setCurrentLocation("PO Issued - Material Preparing at Vendor");
        po.setEtaText("Awaiting Dispatch Update");
        po.setLastTrackingRemarks("PO created and assigned to " + po.getSiteName() + " (" + po.getStateName() + ")");
        po.setLastTrackedAt(now);
        po.setLastTrackedBy(currentUser.getFullName() != null ? currentUser.getFullName() : currentUser.getUserId());
        po.setCreatedBy(currentUser.getFullName() != null ? currentUser.getFullName() : currentUser.getUserId());
        po.setCreatedAt(now);
        po.setUpdatedAt(now);

        if (file != null && !file.isEmpty()) {
            POAttachment att = saveAttachment(file, now);
            po.setAttachmentId(att.getId());
            po.setAttachmentFileName(att.getFileName());
            po.setAttachmentContentType(att.getContentType());
        }

        List<PurchaseOrderItem> items = new ArrayList<>();
        if (req.items() != null) {
            int idx = 0;
            for (POItemInput in : req.items()) {
                if (in.materialName() == null || in.materialName().isBlank()) continue;
                PurchaseOrderItem item = new PurchaseOrderItem();
                item.setPurchaseOrder(po);
                item.setMaterialName(in.materialName().trim());
                item.setMaterialDetails(in.materialDetails() != null ? in.materialDetails().trim() : "");
                item.setUnit(in.unit() != null && !in.unit().isBlank() ? in.unit().trim() : "Nos");
                item.setOrderedQuantity(in.orderedQuantity() != null ? in.orderedQuantity() : 0.0);
                item.setReceivedQuantity(0.0);
                item.setReceived(false);
                item.setSortOrder(idx++);
                items.add(item);
            }
        }
        if (items.isEmpty()) {
            throw new IllegalArgumentException("Please add at least one Material item.");
        }
        po.setItems(items);

        POTrackingUpdate initialUpdate = new POTrackingUpdate();
        initialUpdate.setPurchaseOrder(po);
        initialUpdate.setStatus(initialStatus);
        initialUpdate.setLocationReached("PO Created by Admin");
        initialUpdate.setEtaText("Pending Vendor Call");
        initialUpdate.setRemarks("PO #" + po.getPoNumber() + " uploaded for Vendor: " + po.getVendorName() +
            (po.getVendorContact() != null && !po.getVendorContact().isBlank() ? " (" + po.getVendorContact() + ")" : ""));
        initialUpdate.setUpdatedByName(po.getCreatedBy());
        initialUpdate.setUpdatedByRole(currentUser.getRole().name());
        initialUpdate.setUpdatedAt(now);
        po.setTrackingUpdates(new ArrayList<>(List.of(initialUpdate)));

        PurchaseOrder saved = poRepository.save(po);

        // Notify that exact State & Site's Store Incharge
        String materialListSummary = saved.getItems().stream()
            .map(i -> i.getMaterialName() + " (" + trimZero(i.getOrderedQuantity()) + " " + i.getUnit() + ")")
            .collect(Collectors.joining(", "));
        createNotification(
            saved,
            "SITE",
            "New PO Assigned: " + saved.getPoNumber(),
            "Vendor: " + saved.getVendorName() +
                (saved.getVendorContact() != null && !saved.getVendorContact().isBlank() ? " (" + saved.getVendorContact() + ")" : "") +
                " | Materials: " + materialListSummary
        );

        sendSitePONotificationEmail(saved, materialListSummary);
        return saved;
    }

    @Transactional
    public PurchaseOrder updatePO(UUID id, CreatePORequest req, MultipartFile file, User currentUser) throws IOException {
        PurchaseOrder po = poRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Purchase Order not found"));

        LocalDateTime now = nowIst();
        if (req.poNumber() != null && !req.poNumber().isBlank()) po.setPoNumber(req.poNumber().trim());
        if (req.poDate() != null) po.setPoDate(req.poDate());
        if (req.vendorName() != null && !req.vendorName().isBlank()) po.setVendorName(req.vendorName().trim());
        if (req.vendorContact() != null) po.setVendorContact(req.vendorContact().trim());
        if (req.stateName() != null && !req.stateName().isBlank()) po.setStateName(norm(req.stateName()));
        if (req.siteName() != null && !req.siteName().isBlank()) po.setSiteName(norm(req.siteName()));
        if (req.generalRemarks() != null) po.setGeneralRemarks(req.generalRemarks().trim());

        Location resolvedLoc = resolveLocation(req.locationId(), po.getStateName(), po.getSiteName());
        po.setLocationId(resolvedLoc != null ? resolvedLoc.getId() : null);

        if (file != null && !file.isEmpty()) {
            UUID oldAttId = po.getAttachmentId();
            POAttachment att = saveAttachment(file, now);
            po.setAttachmentId(att.getId());
            po.setAttachmentFileName(att.getFileName());
            po.setAttachmentContentType(att.getContentType());
            if (oldAttId != null) {
                attachmentRepository.deleteById(oldAttId);
            }
        }

        if (req.items() != null && !req.items().isEmpty()) {
            Map<UUID, PurchaseOrderItem> existingById = po.getItems().stream()
                .filter(i -> i.getId() != null)
                .collect(Collectors.toMap(PurchaseOrderItem::getId, i -> i));

            List<PurchaseOrderItem> updatedItems = new ArrayList<>();
            int idx = 0;
            for (POItemInput in : req.items()) {
                if (in.materialName() == null || in.materialName().isBlank()) continue;
                PurchaseOrderItem item = (in.id() != null && existingById.containsKey(in.id()))
                    ? existingById.get(in.id())
                    : new PurchaseOrderItem();
                item.setPurchaseOrder(po);
                item.setMaterialName(in.materialName().trim());
                item.setMaterialDetails(in.materialDetails() != null ? in.materialDetails().trim() : "");
                item.setUnit(in.unit() != null && !in.unit().isBlank() ? in.unit().trim() : "Nos");
                item.setOrderedQuantity(in.orderedQuantity() != null ? in.orderedQuantity() : 0.0);
                if (in.receivedQuantity() != null) {
                    item.setReceivedQuantity(in.receivedQuantity());
                } else if (item.getReceivedQuantity() == null) {
                    item.setReceivedQuantity(0.0);
                }
                if (in.received() != null) {
                    item.setReceived(in.received());
                }
                item.setSortOrder(idx++);
                updatedItems.add(item);
            }
            po.getItems().clear();
            po.getItems().addAll(updatedItems);
            recalculatePOStatusFromItems(po, now, currentUser);
        }

        po.setUpdatedAt(now);
        return poRepository.save(po);
    }

    @Transactional
    public void deletePO(UUID id) {
        PurchaseOrder po = poRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Purchase Order not found"));
        if (po.getAttachmentId() != null) {
            attachmentRepository.deleteById(po.getAttachmentId());
        }
        List<PONotification> notifs = notificationRepository.findByPoId(id);
        if (!notifs.isEmpty()) {
            notificationRepository.deleteAll(notifs);
        }
        poRepository.delete(po);
    }

    @Transactional
    public PurchaseOrder addTrackingUpdate(UUID poId, TrackingUpdateRequest req, User currentUser) {
        PurchaseOrder po = getPurchaseOrderById(poId, currentUser);
        LocalDateTime now = nowIst();
        String actorName = currentUser.getFullName() != null && !currentUser.getFullName().isBlank()
            ? currentUser.getFullName()
            : currentUser.getUserId();

        String newStatus = (req.status() != null && !req.status().isBlank())
            ? req.status().trim().toUpperCase()
            : po.getStatus();

        // Optional per-item received quantities sent alongside update
        if (req.itemUpdates() != null && !req.itemUpdates().isEmpty()) {
            Map<UUID, TrackingItemUpdate> upMap = req.itemUpdates().stream()
                .filter(u -> u.itemId() != null)
                .collect(Collectors.toMap(TrackingItemUpdate::itemId, u -> u, (a, b) -> b));
            for (PurchaseOrderItem item : po.getItems()) {
                TrackingItemUpdate u = upMap.get(item.getId());
                if (u != null) {
                    double ord = item.getOrderedQuantity() != null ? item.getOrderedQuantity() : 0.0;
                    if (Boolean.TRUE.equals(u.received())) {
                        item.setReceived(true);
                        item.setReceivedQuantity(u.receivedQuantity() != null ? u.receivedQuantity() : ord);
                        item.setReceivedAt(now);
                    } else if (u.receivedQuantity() != null) {
                        double rQty = Math.max(0.0, u.receivedQuantity());
                        item.setReceivedQuantity(rQty);
                        item.setReceived(ord > 0 && rQty >= ord);
                        if (item.isReceived()) item.setReceivedAt(now);
                    }
                }
            }
        }

        if ("RECEIVED".equals(newStatus)) {
            for (PurchaseOrderItem item : po.getItems()) {
                double ord = item.getOrderedQuantity() != null ? item.getOrderedQuantity() : 0.0;
                item.setReceived(true);
                if (item.getReceivedQuantity() == null || item.getReceivedQuantity() < ord) {
                    item.setReceivedQuantity(ord);
                }
                if (item.getReceivedAt() == null) item.setReceivedAt(now);
            }
            po.setReceivedAt(now);
            po.setReceivedBy(actorName);
        } else {
            // Check if items are already all received or partially received
            boolean allItemsDone = !po.getItems().isEmpty() && po.getItems().stream().allMatch(PurchaseOrderItem::isReceived);
            boolean anyItemDone = po.getItems().stream().anyMatch(i -> i.isReceived() || (i.getReceivedQuantity() != null && i.getReceivedQuantity() > 0));
            if (allItemsDone) {
                newStatus = "RECEIVED";
                po.setReceivedAt(now);
                po.setReceivedBy(actorName);
            } else if (anyItemDone && !"RECEIVED".equals(newStatus)) {
                newStatus = "PARTIALLY_RECEIVED";
            }
        }

        String locationReached = req.locationReached() != null && !req.locationReached().isBlank()
            ? req.locationReached().trim()
            : ("RECEIVED".equals(newStatus) ? "Received at " + po.getSiteName() : po.getCurrentLocation());

        String etaText = req.etaText() != null && !req.etaText().isBlank()
            ? req.etaText().trim()
            : ("RECEIVED".equals(newStatus) ? "Delivered at Site" : po.getEtaText());

        String remarks = req.remarks() != null ? req.remarks().trim() : "";

        po.setStatus(newStatus);
        po.setCurrentLocation(locationReached);
        po.setEtaText(etaText);
        if (!remarks.isEmpty()) {
            po.setLastTrackingRemarks(remarks);
        }
        po.setLastTrackedAt(now);
        po.setLastTrackedBy(actorName);
        po.setUpdatedAt(now);

        POTrackingUpdate update = new POTrackingUpdate();
        update.setPurchaseOrder(po);
        update.setStatus(newStatus);
        update.setLocationReached(locationReached);
        update.setEtaText(etaText);
        update.setRemarks(remarks.isEmpty() ? statusLabel(newStatus) : remarks);
        update.setUpdatedByName(actorName);
        update.setUpdatedByRole(currentUser.getRole().name());
        update.setUpdatedAt(now);
        po.getTrackingUpdates().add(0, update);

        PurchaseOrder saved = poRepository.save(po);

        String targetAudience = currentUser.getRole() == Role.SUPER_ADMIN ? "SITE" : "ADMIN";
        createNotification(
            saved,
            targetAudience,
            "PO " + saved.getPoNumber() + ": " + statusLabel(newStatus),
            "Site: " + saved.getSiteName() + " (" + saved.getStateName() + ")" +
                (locationReached != null && !locationReached.isBlank() ? " | Location: " + locationReached : "") +
                (etaText != null && !etaText.isBlank() ? " | ETA: " + etaText : "")
        );

        return saved;
    }

    @Transactional
    public PurchaseOrder receiveItems(UUID poId, ReceiveRequest req, User currentUser) {
        PurchaseOrder po = getPurchaseOrderById(poId, currentUser);
        LocalDateTime now = nowIst();
        String actorName = currentUser.getFullName() != null && !currentUser.getFullName().isBlank()
            ? currentUser.getFullName()
            : currentUser.getUserId();

        List<String> actionNotes = new ArrayList<>();

        if (Boolean.TRUE.equals(req.markAllReceived())) {
            for (PurchaseOrderItem item : po.getItems()) {
                double ord = item.getOrderedQuantity() != null ? item.getOrderedQuantity() : 0.0;
                item.setReceived(true);
                item.setReceivedQuantity(ord);
                item.setReceivedAt(now);
            }
            actionNotes.add("All materials marked as Received at " + po.getSiteName());
        } else if (req.itemId() != null) {
            PurchaseOrderItem target = po.getItems().stream()
                .filter(i -> i.getId().equals(req.itemId()))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Material item not found in PO"));

            double ord = target.getOrderedQuantity() != null ? target.getOrderedQuantity() : 0.0;
            if (req.receivedQuantity() != null) {
                double rQty = Math.max(0.0, Math.min(ord > 0 ? ord : Double.MAX_VALUE, req.receivedQuantity()));
                target.setReceivedQuantity(rQty);
                boolean done = ord > 0 ? (rQty >= ord) : Boolean.TRUE.equals(req.received());
                target.setReceived(done);
                target.setReceivedAt(rQty > 0 ? now : null);
                actionNotes.add(target.getMaterialName() + ": Received " + trimZero(rQty) + " / " + trimZero(ord) + " " + target.getUnit());
            } else {
                boolean mark = req.received() == null || req.received();
                target.setReceived(mark);
                target.setReceivedQuantity(mark ? ord : 0.0);
                target.setReceivedAt(mark ? now : null);
                actionNotes.add(target.getMaterialName() + (mark ? " ticked Received (" + trimZero(ord) + " " + target.getUnit() + ")" : " marked Pending"));
            }
        }

        recalculatePOStatusFromItems(po, now, currentUser);

        String remarks = (req.remarks() != null && !req.remarks().isBlank())
            ? req.remarks().trim()
            : String.join("; ", actionNotes);

        po.setLastTrackingRemarks(remarks);
        po.setLastTrackedAt(now);
        po.setLastTrackedBy(actorName);
        po.setUpdatedAt(now);

        POTrackingUpdate update = new POTrackingUpdate();
        update.setPurchaseOrder(po);
        update.setStatus(po.getStatus());
        update.setLocationReached(po.getCurrentLocation());
        update.setEtaText(po.getEtaText());
        update.setRemarks(remarks);
        update.setUpdatedByName(actorName);
        update.setUpdatedByRole(currentUser.getRole().name());
        update.setUpdatedAt(now);
        po.getTrackingUpdates().add(0, update);

        PurchaseOrder saved = poRepository.save(po);

        String targetAudience = currentUser.getRole() == Role.SUPER_ADMIN ? "SITE" : "ADMIN";
        createNotification(
            saved,
            targetAudience,
            "PO " + saved.getPoNumber() + ": " + statusLabel(saved.getStatus()),
            saved.getSiteName() + " (" + saved.getStateName() + ") - " + remarks
        );

        return saved;
    }

    private void recalculatePOStatusFromItems(PurchaseOrder po, LocalDateTime now, User currentUser) {
        if (po.getItems() == null || po.getItems().isEmpty()) return;
        boolean allDone = po.getItems().stream().allMatch(i -> {
            double ord = i.getOrderedQuantity() != null ? i.getOrderedQuantity() : 0.0;
            double rec = i.getReceivedQuantity() != null ? i.getReceivedQuantity() : 0.0;
            return i.isReceived() || (ord > 0 && rec >= ord);
        });
        boolean anyDone = po.getItems().stream().anyMatch(i ->
            i.isReceived() || (i.getReceivedQuantity() != null && i.getReceivedQuantity() > 0)
        );
        String actorName = currentUser.getFullName() != null ? currentUser.getFullName() : currentUser.getUserId();

        if (allDone) {
            po.setStatus("RECEIVED");
            po.setCurrentLocation("Received at " + po.getSiteName());
            po.setEtaText("Delivered");
            po.setReceivedAt(now);
            po.setReceivedBy(actorName);
        } else if (anyDone) {
            po.setStatus("PARTIALLY_RECEIVED");
            po.setReceivedAt(null);
        } else if ("RECEIVED".equals(po.getStatus()) || "PARTIALLY_RECEIVED".equals(po.getStatus())) {
            po.setStatus("IN_TRANSIT");
            po.setReceivedAt(null);
        }
    }

    public POAttachment getAttachmentForPO(UUID poId, User currentUser) {
        PurchaseOrder po = getPurchaseOrderById(poId, currentUser);
        if (po.getAttachmentId() == null) {
            return null;
        }
        return attachmentRepository.findById(po.getAttachmentId()).orElse(null);
    }

    public NotificationListResponse getNotifications(User currentUser) {
        List<PONotification> all = notificationRepository.findAllByOrderByCreatedAtDesc();
        String uid = currentUser.getUserId();

        List<NotificationDTO> visible = all.stream()
            .filter(n -> {
                if (currentUser.getRole() == Role.SUPER_ADMIN) {
                    return true;
                }
                return "SITE".equalsIgnoreCase(n.getAudience()) && matchesNotificationLocation(n, currentUser.getLocation());
            })
            .limit(50)
            .map(n -> new NotificationDTO(
                n.getId(),
                n.getPoId(),
                n.getPoNumber(),
                n.getLocationId(),
                n.getStateName(),
                n.getSiteName(),
                n.getAudience(),
                n.getTitle(),
                n.getMessage(),
                !n.isReadBy(uid),
                n.getCreatedAt()
            ))
            .collect(Collectors.toList());

        long unreadCount = visible.stream().filter(NotificationDTO::unread).count();
        return new NotificationListResponse(unreadCount, visible);
    }

    @Transactional
    public void markNotificationRead(UUID notifId, User currentUser) {
        notificationRepository.findById(notifId).ifPresent(n -> {
            n.markReadBy(currentUser.getUserId());
            notificationRepository.save(n);
        });
    }

    @Transactional
    public void markAllNotificationsRead(User currentUser) {
        List<PONotification> all = notificationRepository.findAllByOrderByCreatedAtDesc();
        String uid = currentUser.getUserId();
        List<PONotification> toSave = new ArrayList<>();
        for (PONotification n : all) {
            boolean canSee = currentUser.getRole() == Role.SUPER_ADMIN
                || ("SITE".equalsIgnoreCase(n.getAudience()) && matchesNotificationLocation(n, currentUser.getLocation()));
            if (canSee && !n.isReadBy(uid)) {
                n.markReadBy(uid);
                toSave.add(n);
            }
        }
        if (!toSave.isEmpty()) {
            notificationRepository.saveAll(toSave);
        }
    }

    private POAttachment saveAttachment(MultipartFile file, LocalDateTime now) throws IOException {
        POAttachment att = new POAttachment();
        att.setFileName(file.getOriginalFilename() != null ? file.getOriginalFilename() : "PO_Document");
        att.setContentType(file.getContentType() != null ? file.getContentType() : "application/octet-stream");
        att.setFileSize(file.getSize());
        att.setData(file.getBytes());
        att.setUploadedAt(now);
        return attachmentRepository.save(att);
    }

    private void createNotification(PurchaseOrder po, String audience, String title, String message) {
        PONotification n = new PONotification();
        n.setPoId(po.getId());
        n.setPoNumber(po.getPoNumber());
        n.setLocationId(po.getLocationId());
        n.setStateName(po.getStateName());
        n.setSiteName(po.getSiteName());
        n.setAudience(audience);
        n.setTitle(title);
        n.setMessage(message);
        n.setReadByUsers("");
        n.setCreatedAt(nowIst());
        notificationRepository.save(n);
    }

    private void sendSitePONotificationEmail(PurchaseOrder po, String materialListSummary) {
        if (mailSender == null || senderEmail == null || senderEmail.isBlank()) {
            return;
        }
        try {
            List<User> siteIncharges = userRepository.findAll().stream()
                .filter(u -> u.isActive() && u.getRole() == Role.STORE_INCHARGE && u.getLocation() != null && matchesUserLocation(po, u.getLocation()))
                .toList();
            for (User u : siteIncharges) {
                if (u.getEmail() != null && !u.getEmail().isBlank()) {
                    SimpleMailMessage msg = new SimpleMailMessage();
                    msg.setFrom(senderEmail);
                    msg.setTo(u.getEmail());
                    msg.setSubject("New PO Assigned (" + po.getPoNumber() + ") - " + po.getSiteName() + ", " + po.getStateName());
                    msg.setText(
                        "Hello " + (u.getFullName() != null ? u.getFullName() : u.getUserId()) + ",\n\n" +
                        "A new Purchase Order has been assigned to your site:\n" +
                        "- PO Number: " + po.getPoNumber() + "\n" +
                        "- State / Site: " + po.getStateName() + " / " + po.getSiteName() + "\n" +
                        "- Vendor: " + po.getVendorName() + " (" + po.getVendorContact() + ")\n" +
                        "- Materials: " + materialListSummary + "\n\n" +
                        "Please login to Finsen Store -> PO Tracker to check full details, call the vendor, and update live material transit status.\n"
                    );
                    mailSender.send(msg);
                }
            }
        } catch (Exception ignored) {
            // Never fail PO creation if SMTP is not configured
        }
    }

    private String statusLabel(String status) {
        if (status == null) return "Order Placed";
        return switch (status.toUpperCase()) {
            case "ORDER_PLACED" -> "PO Created";
            case "NOT_DISPATCHED" -> "Abhi Nikla Nahi (Not Dispatched)";
            case "DISPATCHED" -> "Material Nikal Gaya (Dispatched)";
            case "IN_TRANSIT" -> "Raste Mein Hai (In Transit)";
            case "OUT_FOR_DELIVERY" -> "Site Ke Paas Pahucha";
            case "PARTIALLY_RECEIVED" -> "Partially Received";
            case "RECEIVED" -> "Material Received ✅";
            default -> status;
        };
    }

    private String trimZero(Double val) {
        if (val == null) return "0";
        if (val == Math.floor(val)) return String.valueOf(val.longValue());
        return String.valueOf(val);
    }
}
