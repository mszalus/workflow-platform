package com.wfp.workflow.entity;

import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaAnnotation;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import jakarta.persistence.Entity;
import org.hibernate.annotations.Filter;

import static com.tngtech.archunit.base.DescribedPredicate.describe;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;

@AnalyzeClasses(packages = "com.wfp", importOptions = ImportOption.DoNotIncludeTests.class)
class TenantFilterTest {

    private static final DescribedPredicate<JavaAnnotation<?>> TENANT_FILTER = describe(
            "@Filter(name = \"tenantFilter\")",
            annotation -> annotation.getRawType().isEquivalentTo(Filter.class)
                    && annotation.as(Filter.class).name().equals("tenantFilter"));

    @ArchTest
    static final ArchRule everyEntityHasTheTenantFilter = classes()
            .that().areAnnotatedWith(Entity.class)
            .and().doNotBelongToAnyOf(ItemType.class, FieldOption.class)
            .should().beAnnotatedWith(TENANT_FILTER)
            .because("an unfiltered entity leaks data across tenants; "
                    + "ItemType and FieldOption have no tenant column and are reached through their filtered parent");
}
