package com.wfp.workflow;

import com.wfp.security.context.TenantContext;
import com.wfp.workflow.engine.Samples;
import com.wfp.workflow.engine.flowable.DeploymentService;
import org.flowable.engine.RepositoryService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.empty;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CandidateGroupsTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private DeploymentService deploymentService;

    @Autowired
    private RepositoryService repositoryService;

    private final String tenant = "tenant-" + UUID.randomUUID();

    @BeforeEach
    void createProject() throws Exception {
        TenantContext.runAs(tenant, () -> {
            deploymentService.deploy("cancelAnywhere", null,
                    restricted("valid/cancel-anywhere", "open", "triage, leads"));
            deploymentService.deploy("approval", null, restricted("valid/approval-subprocess", "legal", "lawyers"));
        });
        asAdmin(post("/api/projects"), """
                {"key":"PROJ","name":"Platform","itemTypes":[{"name":"Task","workflowKey":"cancelAnywhere"},
                                                             {"name":"Request","workflowKey":"approval"}]}
                """).andExpect(status().isCreated());
    }

    @AfterEach
    void deleteDeployments() {
        repositoryService.createDeploymentQuery().deploymentTenantId(tenant).list()
                .forEach(deployment -> repositoryService.deleteDeployment(deployment.getId(), true));
    }

    @Test
    void refusesEveryWayOutOfAStatusToAUserOutsideItsGroups() throws Exception {
        createItem("Task");

        transition("finish", "sales").andExpect(status().isForbidden());
        transition("finish").andExpect(status().isForbidden());
        transition("cancelStart", "sales").andExpect(status().isForbidden());

        item("sales")
                .andExpect(jsonPath("$.statusName").value("Open"))
                .andExpect(jsonPath("$.transitions", empty()));
    }

    @Test
    void aMemberOfOneOfTheGroupsMovesTheItem() throws Exception {
        createItem("Task");

        item("leads").andExpect(jsonPath("$.transitions[*].id", containsInAnyOrder("finish", "cancelStart")));
        transition("finish", "leads").andExpect(status().isOk());
    }

    @Test
    void anyoneMovesAnItemOutOfAStatusWithoutGroups() throws Exception {
        createItem("Request");

        transition("submit").andExpect(status().isOk());
    }

    @Test
    void onlyAMemberOfItsGroupsCompletesAStep() throws Exception {
        createItem("Request");
        transition("submit");

        item("sales").andExpect(jsonPath("$.openSteps[*].id", contains("finance")));
        completeStep("legal", "sales").andExpect(status().isForbidden());
        completeStep("finance", "sales").andExpect(status().isOk());
        item("lawyers").andExpect(jsonPath("$.openSteps[*].id", contains("legal")));
        completeStep("legal", "lawyers")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statusName").value("Approved"));
    }

    @Test
    void anAdminActsWithoutBeingInTheGroups() throws Exception {
        createItem("Task");
        asAdmin(get("/api/items/PROJ-1"), null)
                .andExpect(jsonPath("$.transitions[*].id", containsInAnyOrder("finish", "cancelStart")));
        asAdmin(post("/api/items/PROJ-1/transitions"), "{\"transitionId\":\"finish\"}").andExpect(status().isOk());

        createItem("Request");
        asAdmin(post("/api/items/PROJ-2/transitions"), "{\"transitionId\":\"submit\"}").andExpect(status().isOk());
        asAdmin(post("/api/items/PROJ-2/steps"), "{\"stepId\":\"legal\"}").andExpect(status().isOk());
    }

    private static String restricted(String sample, String taskId, String groups) {
        String task = "<userTask id=\"" + taskId + "\"";
        return Samples.xml(sample).replace(task, task + " flowable:candidateGroups=\"" + groups + "\"");
    }

    private void createItem(String type) throws Exception {
        send(post("/api/items"), "{\"project\":\"PROJ\",\"type\":\"" + type + "\",\"title\":\"New supplier\"}",
                TestRoles.USER).andExpect(status().isCreated());
    }

    private ResultActions item(String... groups) throws Exception {
        return send(get("/api/items/PROJ-1"), null, TestRoles.USER, groups);
    }

    private ResultActions transition(String transitionId, String... groups) throws Exception {
        return send(post("/api/items/PROJ-1/transitions"), "{\"transitionId\":\"" + transitionId + "\"}",
                TestRoles.USER, groups);
    }

    private ResultActions completeStep(String stepId, String... groups) throws Exception {
        return send(post("/api/items/PROJ-1/steps"), "{\"stepId\":\"" + stepId + "\"}", TestRoles.USER, groups);
    }

    private ResultActions asAdmin(MockHttpServletRequestBuilder request, String body) throws Exception {
        return send(request, body, TestRoles.ADMIN);
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String body, List<GrantedAuthority> roles,
                               String... groups) throws Exception {
        request.with(jwt().jwt(token -> {
            token.claim("preferred_username", "alice").claim("organization", List.of(tenant));
            if (groups.length > 0) {
                token.claim("groups", List.of(groups));
            }
        }).authorities(roles));
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }
}
