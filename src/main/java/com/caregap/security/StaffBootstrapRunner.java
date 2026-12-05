
package com.caregap.security;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import com.caregap.repository.StaffUserRepository;
import com.caregap.service.AuthService;

@Component
public class StaffBootstrapRunner implements ApplicationRunner {

    private final Environment environment;
    private final StaffUserRepository staffUserRepository;
    private final AuthService authService;

    public StaffBootstrapRunner(
            Environment environment,
            StaffUserRepository staffUserRepository,
            AuthService authService) {
        this.environment = environment;
        this.staffUserRepository = staffUserRepository;
        this.authService = authService;
    }

    @Override
    public void run(ApplicationArguments args) {
        String name = environment.getProperty("CAREGAP_ADMIN_NAME");
        String email = environment.getProperty("CAREGAP_ADMIN_EMAIL");
        String password = environment.getProperty("CAREGAP_ADMIN_PASSWORD");

        // Do nothing during normal startup unless bootstrap is requested.
        if (name == null && email == null && password == null) {
            return;
        }

        // Fail safely if only some credentials were supplied.
        if (name == null || email == null || password == null
                || name.isBlank() || email.isBlank() || password.isBlank()) {
            throw new IllegalStateException(
                    "All CAREGAP_ADMIN_* environment variables must be provided."
            );
        }

        // Never create another bootstrap admin if staff already exist.
        if (staffUserRepository.count() > 0) {
            System.out.println(
                    "CareGap bootstrap skipped: staff accounts already exist."
            );
            return;
        }

        authService.registerStaff(
                name.trim(),
                email.trim(),
                password,
                "ADMIN"
        );

        System.out.println("CareGap initial admin created.");
    }
}
