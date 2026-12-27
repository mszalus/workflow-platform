package com.wfp.workflow.controller;

import com.wfp.common.dto.PagedResponse;
import com.wfp.workflow.dto.AttachmentDto;
import com.wfp.workflow.dto.CommentDto;
import com.wfp.workflow.dto.CompleteStepRequest;
import com.wfp.workflow.dto.CreateCommentRequest;
import com.wfp.workflow.dto.CreateItemRequest;
import com.wfp.workflow.dto.ItemDto;
import com.wfp.workflow.dto.ItemFilter;
import com.wfp.workflow.dto.ItemHistoryEntry;
import com.wfp.workflow.dto.TransitionItemRequest;
import com.wfp.workflow.entity.ItemAttachment;
import com.wfp.workflow.service.AttachmentService;
import com.wfp.workflow.service.Caller;
import com.wfp.workflow.service.CommentService;
import com.wfp.workflow.service.ItemHistoryService;
import com.wfp.workflow.service.ItemService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.propertyeditors.StringArrayPropertyEditor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/items")
@RequiredArgsConstructor
public class ItemController {

    private final ItemService itemService;
    private final CommentService commentService;
    private final ItemHistoryService historyService;
    private final AttachmentService attachmentService;

    @InitBinder
    void keepCommasInsideFilterValues(WebDataBinder binder) {
        binder.registerCustomEditor(String[].class, new StringArrayPropertyEditor(null));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ItemDto create(@Valid @RequestBody CreateItemRequest request, JwtAuthenticationToken authentication) {
        return itemService.create(request, caller(authentication));
    }

    @GetMapping
    public PagedResponse<ItemDto> list(@RequestParam(required = false) String project,
                                       @RequestParam(required = false) String assignee,
                                       @RequestParam(name = "filter", required = false) String[] filters,
                                       @RequestParam(required = false) String sort,
                                       @RequestParam(defaultValue = "0") int page,
                                       @RequestParam(defaultValue = "25") int size,
                                       @AuthenticationPrincipal Jwt jwt) {
        List<ItemFilter> parsed = filters == null ? List.of() : Arrays.stream(filters).map(ItemFilter::parse).toList();
        return itemService.list(project, assignee, parsed, username(jwt), sort, page, size);
    }

    @GetMapping("/{key}")
    public ItemDto get(@PathVariable String key, JwtAuthenticationToken authentication) {
        return itemService.get(key, caller(authentication));
    }

    @PatchMapping("/{key}")
    public ItemDto update(@PathVariable String key, @RequestBody Map<String, Object> changes,
                          JwtAuthenticationToken authentication) {
        return itemService.update(key, changes, caller(authentication));
    }

    @PostMapping("/{key}/transitions")
    public ItemDto transition(@PathVariable String key, @Valid @RequestBody TransitionItemRequest request,
                              JwtAuthenticationToken authentication) {
        return itemService.transition(key, request.getTransitionId(), request.getReason(), caller(authentication));
    }

    @PostMapping("/{key}/steps")
    public ItemDto completeStep(@PathVariable String key, @Valid @RequestBody CompleteStepRequest request,
                                JwtAuthenticationToken authentication) {
        return itemService.completeStep(key, request.getStepId(), request.getReason(), caller(authentication));
    }

    @GetMapping("/{key}/history")
    public List<ItemHistoryEntry> history(@PathVariable String key) {
        return historyService.history(key);
    }

    @GetMapping("/{key}/comments")
    public List<CommentDto> comments(@PathVariable String key) {
        return commentService.listForItem(key);
    }

    @PostMapping("/{key}/comments")
    @ResponseStatus(HttpStatus.CREATED)
    public CommentDto addComment(@PathVariable String key, @Valid @RequestBody CreateCommentRequest request,
                                 @AuthenticationPrincipal Jwt jwt) {
        return commentService.addToItem(key, request.getContent(), username(jwt));
    }

    @GetMapping("/{key}/attachments")
    public List<AttachmentDto> attachments(@PathVariable String key) {
        return attachmentService.list(key);
    }

    @PostMapping(path = "/{key}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public AttachmentDto addAttachment(@PathVariable String key, @RequestParam MultipartFile file,
                                       @AuthenticationPrincipal Jwt jwt) {
        return attachmentService.add(key, file, username(jwt));
    }

    @GetMapping("/{key}/attachments/{id}/content")
    public ResponseEntity<byte[]> downloadAttachment(@PathVariable String key, @PathVariable UUID id) {
        ItemAttachment attachment = attachmentService.download(key, id);
        ContentDisposition disposition = ContentDisposition.attachment()
                .filename(attachment.getFileName(), StandardCharsets.UTF_8)
                .build();
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .body(attachment.getContent());
    }

    @DeleteMapping("/{key}/attachments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAttachment(@PathVariable String key, @PathVariable UUID id, @AuthenticationPrincipal Jwt jwt,
                                 HttpServletRequest request) {
        attachmentService.delete(key, id, username(jwt), request.isUserInRole("ADMIN"));
    }

    private static Caller caller(JwtAuthenticationToken authentication) {
        Jwt jwt = authentication.getToken();
        List<String> groups = Objects.requireNonNullElse(jwt.getClaimAsStringList("groups"), List.of());
        boolean admin = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
        return new Caller(username(jwt), Set.copyOf(groups), admin);
    }

    private static String username(Jwt jwt) {
        return jwt.getClaimAsString("preferred_username");
    }
}
