package com.finsen.store;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.finsen.store.controller.PurchaseOrderController;
import com.finsen.store.dto.PurchaseOrderDTOs.*;
import com.finsen.store.entity.Location;
import com.finsen.store.entity.PurchaseOrder;
import com.finsen.store.entity.Role;
import com.finsen.store.entity.User;
import com.finsen.store.repository.LocationRepository;
import com.finsen.store.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
public class PurchaseOrderServiceTest {

    @Autowired
    private PurchaseOrderController poController;

    @Autowired
    private LocationRepository locationRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ObjectMapper objectMapper;

    private Authentication authFor(User user) {
        UsernamePasswordAuthenticationToken token =
            new UsernamePasswordAuthenticationToken(user, null, user.getAuthorities());
        SecurityContextHolder.getContext().setAuthentication(token);
        return token;
    }

    @Test
    public void testEndToEndPOFlowAndSiteIsolation() throws Exception {
        // Prepare test locations & users
        Location mpPhalodi = locationRepository.save(
            new Location(null, "Phalodi Site (Madhya Pradesh)", "MAD-PHA", "Phalodi, Madhya Pradesh", "Madhya Pradesh", "Phalodi Site", true)
        );
        Location rajBarmer = locationRepository.save(
            new Location(null, "Barmer Site (Rajasthan)", "RAJ-BAR", "Barmer, Rajasthan", "Rajasthan", "Barmer Site", true)
        );

        User admin = userRepository.findByUserId("admin").orElseThrow();
        User phalodiIncharge = userRepository.save(
            new User(null, "po_test_phalodi_" + UUID.randomUUID().toString().substring(0, 6), "p@test.com", "pass", "pass", "Phalodi Incharge", Role.STORE_INCHARGE, mpPhalodi, true)
        );
        User barmerIncharge = userRepository.save(
            new User(null, "po_test_barmer_" + UUID.randomUUID().toString().substring(0, 6), "b@test.com", "pass", "pass", "Barmer Incharge", Role.STORE_INCHARGE, rajBarmer, true)
        );
        User phalodiViewer = userRepository.save(
            new User(null, "po_test_viewer_" + UUID.randomUUID().toString().substring(0, 6), "v@test.com", "pass", "pass", "Phalodi Viewer", Role.USER, mpPhalodi, true)
        );

        try {
            // 1. Admin creates PO with PDF attachment for Madhya Pradesh -> Phalodi Site
            Authentication adminAuth = authFor(admin);
            CreatePORequest createReq = new CreatePORequest(
                "PO-TEST-901",
                LocalDate.now(),
                "Shree Balaji Steels",
                "9876543210",
                "Madhya Pradesh",
                "Phalodi Site",
                mpPhalodi.getId(),
                "Urgent TMT delivery",
                "ORDER_PLACED",
                List.of(
                    new POItemInput(null, "8mm TMT Bar", "Fe550D", "Kg", 5000.0, null, null),
                    new POItemInput(null, "12mm TMT Bar", "Fe550D", "Kg", 10000.0, null, null)
                )
            );
            MockMultipartFile pdfFile = new MockMultipartFile(
                "file", "po_901.pdf", "application/pdf", "%PDF-1.4 mock content".getBytes(StandardCharsets.UTF_8)
            );
            ResponseEntity<?> createdRes = poController.createPO(adminAuth, objectMapper.writeValueAsString(createReq), pdfFile);
            assertEquals(200, createdRes.getStatusCode().value());
            PurchaseOrder createdPo = (PurchaseOrder) createdRes.getBody();
            assertNotNull(createdPo);
            assertNotNull(createdPo.getAttachmentId());
            assertEquals(2, createdPo.getItems().size());
            assertEquals(15000.0, createdPo.getTotalOrderedQty());
            assertEquals(15000.0, createdPo.getTotalPendingQty());

            // 2. Phalodi Incharge sees notification and PO; Barmer Incharge does NOT
            Authentication phalodiAuth = authFor(phalodiIncharge);
            NotificationListResponse phalodiNotifs = poController.getNotifications(phalodiAuth).getBody();
            assertNotNull(phalodiNotifs);
            assertTrue(phalodiNotifs.unreadCount() >= 1);
            assertTrue(phalodiNotifs.notifications().stream().anyMatch(n -> "PO-TEST-901".equals(n.poNumber())));

            List<PurchaseOrder> phalodiList = poController.listPOs(phalodiAuth, null, null, null, null, null).getBody();
            assertNotNull(phalodiList);
            assertTrue(phalodiList.stream().anyMatch(p -> "PO-TEST-901".equals(p.getPoNumber())));

            Authentication barmerAuth = authFor(barmerIncharge);
            List<PurchaseOrder> barmerList = poController.listPOs(barmerAuth, null, null, null, null, null).getBody();
            assertNotNull(barmerList);
            assertFalse(barmerList.stream().anyMatch(p -> "PO-TEST-901".equals(p.getPoNumber())));

            NotificationListResponse barmerNotifs = poController.getNotifications(barmerAuth).getBody();
            assertNotNull(barmerNotifs);
            assertFalse(barmerNotifs.notifications().stream().anyMatch(n -> "PO-TEST-901".equals(n.poNumber())));

            // 3. Phalodi Incharge downloads attachment and posts tracking update
            authFor(phalodiIncharge);
            ResponseEntity<?> attRes = poController.getAttachment(phalodiAuth, createdPo.getId());
            assertEquals(200, attRes.getStatusCode().value());

            ResponseEntity<?> trackRes = poController.addTrackingUpdate(
                phalodiAuth,
                createdPo.getId(),
                new TrackingUpdateRequest("IN_TRANSIT", "Indore Bypass", "Approx 1 Day", "Vendor confirmed dispatch", null)
            );
            assertEquals(200, trackRes.getStatusCode().value());
            PurchaseOrder trackedPo = (PurchaseOrder) trackRes.getBody();
            assertNotNull(trackedPo);
            assertEquals("IN_TRANSIT", trackedPo.getStatus());
            assertEquals("Indore Bypass", trackedPo.getCurrentLocation());
            assertEquals("Approx 1 Day", trackedPo.getEtaText());
            assertTrue(trackedPo.getTrackingUpdates().size() >= 2);

            // 4. Phalodi Incharge ticks first item (5000 Kg) as received -> PARTIALLY_RECEIVED
            UUID item1Id = trackedPo.getItems().get(0).getId();
            PurchaseOrder partialPo = (PurchaseOrder) poController.receiveItems(
                phalodiAuth,
                createdPo.getId(),
                new ReceiveRequest(item1Id, null, true, false, "8mm TMT arrived at site")
            ).getBody();
            assertNotNull(partialPo);
            assertEquals("PARTIALLY_RECEIVED", partialPo.getStatus());
            assertEquals(5000.0, partialPo.getTotalReceivedQty());
            assertEquals(10000.0, partialPo.getTotalPendingQty());

            // 5. Viewer can read summary & search, but CANNOT update tracking
            Authentication viewerAuth = authFor(phalodiViewer);
            POSummaryResponse viewerSummary = poController.getSummary(viewerAuth, null, null, null, "8mm TMT").getBody();
            assertNotNull(viewerSummary);
            assertEquals(15000.0, viewerSummary.totalOrderedQty());
            assertEquals(5000.0, viewerSummary.totalReceivedQty());
            assertEquals(10000.0, viewerSummary.totalPendingQty());

            assertThrows(AccessDeniedException.class, () ->
                poController.receiveItems(viewerAuth, createdPo.getId(), new ReceiveRequest(null, null, true, true, "Attempt"))
            );

            // 6. Incharge marks full PO received
            authFor(phalodiIncharge);
            PurchaseOrder fullPo = (PurchaseOrder) poController.receiveItems(
                phalodiAuth,
                createdPo.getId(),
                new ReceiveRequest(null, null, true, true, "All TMT unloaded")
            ).getBody();
            assertNotNull(fullPo);
            assertEquals("RECEIVED", fullPo.getStatus());
            assertEquals(15000.0, fullPo.getTotalReceivedQty());
            assertEquals(0.0, fullPo.getTotalPendingQty());

            // Cleanup PO
            authFor(admin);
            poController.deletePO(createdPo.getId());
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}
