package com.caregap;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;


@RestController
@RequestMapping("/api/tasks")
public class CareTaskController {

    private final CareTaskRepository repository;

    public CareTaskController(CareTaskRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<CareTask> getAllTasks() {
        return repository.findAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CareTask createTask(@RequestBody Map<String, Object> body) {
        String patientReference
                = body.get("patientReference") instanceof String value
                ? value.trim() : "";

        String taskTitle
                = body.get("taskTitle") instanceof String value
                ? value.trim() : "";

        if (patientReference.isBlank() || taskTitle.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "patientReference and taskTitle are required"
            );
        }

        CareTask task = new CareTask();
        task.setPatientReference(patientReference);
        task.setTaskTitle(taskTitle);

        Object description = body.get("description");
        if (description instanceof String value) {
            task.setDescription(value);
        }

        Object priority = body.get("priority");
        if (priority instanceof String value) {
            task.setPriority(value.toUpperCase());
        }

        Object dueDate = body.get("dueDate");
        if (dueDate instanceof String value && !value.isBlank()) {
            try {
                task.setDueDate(java.time.LocalDate.parse(value));
            } catch (java.time.format.DateTimeParseException ex) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "dueDate must use YYYY-MM-DD format"
                );
            }
        }

        Object referralRequired = body.get("referralRequired");
        if (referralRequired instanceof Boolean value) {
            task.setReferralRequired(value);
        }

        return repository.save(task);
    }

    @GetMapping("/{id}")
    public CareTask getTaskById(@PathVariable Long id) {
        CareTask task = repository.findById(id);

        if (task == null) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Task not found with ID: " + id
            );
        }

        return task;
    }

    @PutMapping("/{id}")
    public CareTask updateTask(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {

        if (repository.findById(id) == null) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Task not found with ID: " + id
            );
        }

        String patientReference
                = body.get("patientReference") instanceof String value
                ? value.trim() : "";

        String taskTitle
                = body.get("taskTitle") instanceof String value
                ? value.trim() : "";

        if (patientReference.isBlank() || taskTitle.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "patientReference and taskTitle are required"
            );
        }

        CareTask task = new CareTask();
        task.setPatientReference(patientReference);
        task.setTaskTitle(taskTitle);

        Object description = body.get("description");
        if (description instanceof String value) {
            task.setDescription(value);
        }

        Object priority = body.get("priority");
        if (priority instanceof String value) {
            task.setPriority(value.toUpperCase());
        }

        Object status = body.get("status");
        if (status instanceof String value) {
            task.setStatus(value.toUpperCase());
        }

        Object dueDate = body.get("dueDate");
        if (dueDate instanceof String value && !value.isBlank()) {
            try {
                task.setDueDate(java.time.LocalDate.parse(value));
            } catch (java.time.format.DateTimeParseException ex) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "dueDate must use YYYY-MM-DD format"
                );
            }
        }

        Object referralRequired = body.get("referralRequired");
        if (referralRequired instanceof Boolean value) {
            task.setReferralRequired(value);
        }

        CareTask updatedTask = repository.update(id, task);

        return updatedTask;
    }
    @DeleteMapping("/{id}")
    public Map<String, String> deleteTask(@PathVariable Long id) {
        boolean deleted = repository.delete(id);

        if (!deleted) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Task not found with ID: " + id
            );
        }

        return Map.of(
                "message", "Task deleted successfully",
                "id", String.valueOf(id)
        );
    }
}
