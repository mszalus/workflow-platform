package com.wfp.workflow;

import com.wfp.security.context.TenantContext;
import com.wfp.workflow.entity.Notification;
import com.wfp.workflow.entity.NotificationType;
import com.wfp.workflow.repository.NotificationRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NotificationControllerTest {

    private static final String TENANT = "tenant-notifications";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private NotificationRepository notificationRepository;

    private Notification bobsNotification;

    @BeforeEach
    void setUp() {
        bobsNotification = Notification.builder()
                .userId("bob")
                .tenantId(TENANT)
                .title("PROJ-1 assigned to you")
                .message("Fix login")
                .type(NotificationType.ITEM_ASSIGNED)
                .referenceId("PROJ-1")
                .referenceType("ITEM")
                .build();
        TenantContext.runAs(TENANT, () -> notificationRepository.save(bobsNotification));
    }

    @AfterEach
    void tearDown() {
        TenantContext.runAs(TENANT, () -> notificationRepository.delete(bobsNotification));
    }

    @Test
    void marksYourOwnNotificationAsRead() throws Exception {
        markBobsNotificationAsReadBy("bob");

        expectBobsUnreadCount(0);
    }

    @Test
    void doesNotMarkANotificationOfAnotherUserInTheTenant() throws Exception {
        markBobsNotificationAsReadBy("alice");

        expectBobsUnreadCount(1);
    }

    private void markBobsNotificationAsReadBy(String user) throws Exception {
        mockMvc.perform(put("/api/notifications/mark-read")
                        .with(jwt().jwt(j -> j.claim("preferred_username", user)
                                .claim("organization", List.of(TENANT))).authorities(TestRoles.USER))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("[\"" + bobsNotification.getId() + "\"]"))
                .andExpect(status().isOk());
    }

    private void expectBobsUnreadCount(int count) throws Exception {
        mockMvc.perform(get("/api/notifications/unread-count")
                        .with(jwt().jwt(j -> j.claim("preferred_username", "bob")
                                .claim("organization", List.of(TENANT))).authorities(TestRoles.USER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(count));
    }
}
