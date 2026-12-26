package com.wfp.workflow;

import com.wfp.security.context.TenantContext;
import com.wfp.workflow.dto.CreateItemRequest;
import com.wfp.workflow.dto.ProjectDto;
import com.wfp.workflow.engine.Samples;
import com.wfp.workflow.engine.flowable.DeploymentService;
import com.wfp.workflow.entity.Item;
import com.wfp.workflow.entity.Priority;
import com.wfp.workflow.repository.ItemRepository;
import com.wfp.workflow.service.AuditService;
import com.wfp.workflow.service.Caller;
import com.wfp.workflow.service.ItemService;
import com.wfp.workflow.service.ProjectService;
import org.flowable.engine.RepositoryService;
import org.flowable.engine.TaskService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ItemConcurrencyTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoSpyBean
    private AuditService auditService;

    @Autowired
    private ItemService itemService;

    @Autowired
    private ProjectService projectService;

    @Autowired
    private DeploymentService deploymentService;

    @Autowired
    private RepositoryService repositoryService;

    @Autowired
    private TaskService taskService;

    @Autowired
    private ItemRepository itemRepository;

    @Autowired
    private PlatformTransactionManager transactionManager;

    private final String tenant = "tenant-" + UUID.randomUUID();

    @BeforeEach
    void createItem() {
        TenantContext.runAs(tenant, () -> {
            deploymentService.deploy("simple", null, Samples.xml("valid/simple"));
            ProjectDto.ItemTypeDto task = new ProjectDto.ItemTypeDto();
            task.setName("Task");
            task.setWorkflowKey("simple");
            ProjectDto project = new ProjectDto();
            project.setKey("PROJ");
            project.setName("Platform");
            project.setItemTypes(List.of(task));
            projectService.create(project, "admin");
            CreateItemRequest item = new CreateItemRequest();
            item.setProject("PROJ");
            item.setType("Task");
            item.setTitle("Fix login");
            itemService.create(item, caller("alice"));
        });
    }

    @AfterEach
    void deleteDeployments() {
        repositoryService.createDeploymentQuery().deploymentTenantId(tenant).list()
                .forEach(deployment -> repositoryService.deleteDeployment(deployment.getId(), true));
    }

    @Test
    void anEditThatOverlapsATransitionFailsAndLeavesTheStatusInStepWithTheEngine() {
        TenantContext.runAs(tenant, () -> {
            assertThatThrownBy(() -> inNewTransaction(() -> {
                int version = itemRepository.findByKey("PROJ-1").orElseThrow().getVersion();
                inNewTransaction(() -> itemService.transition("PROJ-1", "startWork", null, caller("bob")));
                itemService.update("PROJ-1", Map.of("version", version, "priority", "HIGH"), caller("alice"));
            })).isInstanceOf(OptimisticLockingFailureException.class);

            Item item = itemRepository.findByKey("PROJ-1").orElseThrow();
            assertThat(engineStatus(item)).isEqualTo("doing");
            assertThat(item.getStatusKey()).isEqualTo("doing");
            assertThat(item.getPriority()).isEqualTo(Priority.MEDIUM);
        });
    }

    @Test
    void theLoserOfTwoCollidingTransitionsGetsAConflict() throws Exception {
        CyclicBarrier bothMoving = new CyclicBarrier(2);
        doAnswer(call -> {
            bothMoving.await(10, TimeUnit.SECONDS);
            return call.callRealMethod();
        }).when(auditService).record(eq("item.transitioned"), any(), any(), any(), any());

        try (ExecutorService users = Executors.newFixedThreadPool(2)) {
            Future<Integer> first = users.submit(this::startWork);
            Future<Integer> second = users.submit(this::startWork);

            assertThat(List.of(first.get(), second.get())).containsExactlyInAnyOrder(200, 409);
        }
    }

    private int startWork() throws Exception {
        return mockMvc.perform(post("/api/items/PROJ-1/transitions")
                        .with(jwt().jwt(token -> token.claim("preferred_username", "bob")
                                .claim("organization", List.of(tenant))).authorities(TestRoles.USER))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"transitionId\":\"startWork\"}"))
                .andReturn().getResponse().getStatus();
    }

    private void inNewTransaction(Runnable action) {
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);
        transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        transaction.executeWithoutResult(status -> action.run());
    }

    private String engineStatus(Item item) {
        return taskService.createTaskQuery().taskTenantId(tenant).processInstanceId(item.getRunId())
                .singleResult().getTaskDefinitionKey();
    }

    private static Caller caller(String username) {
        return new Caller(username, Set.of(), false);
    }
}
