# AI Workflow Comparison

## Objective

The objective of this assignment was to compare two AI-assisted development workflows by implementing the same React feature using different prompting strategies. The first implementation used a single vague prompt with minimal guidance, while the second used a structured prompt containing project requirements, constraints, validation, accessibility expectations, verification steps, and testing requirements. The goal was to evaluate how prompt quality affects the final implementation and the amount of manual review required.

## Feature Built

**User Settings Dashboard**

The feature consists of a user settings form with fields for full name, email, theme preference, language, notifications, password, and password confirmation.

## Round One

### Prompt Used

A single vague prompt asking the AI to create a React settings dashboard.

### Problems Encountered

The generated implementation required significant manual review. Form validation, testing, and reusable architecture were not part of the generated solution, making it more difficult to verify correctness.

### Review Effort

Considerable manual inspection was required to identify missing functionality and determine what additional improvements were needed.

### Missing Features

* Schema-based validation
* Automated tests
* Reusable form components
* Accessibility attributes
* Structured project organization

---

## Round Two

### Prompt Used

A detailed prompt specifying React + Vite, React Hook Form, Zod validation, reusable components, accessibility requirements, responsive layout, verification, and automated testing.

### Planning

The generated solution separated responsibilities into dedicated components, validation schemas, and page-level logic instead of placing everything inside a single component.

### Verification

The form uses React Hook Form with a Zod schema for validation, including password confirmation through a schema refinement. Submit is disabled until the form is valid or while submitting.

### Testing

Vitest and React Testing Library were configured, and tests verify the disabled submit button, validation errors, and successful form submission.

### Accessibility

Reusable input, select, and checkbox components include associated labels, `aria-invalid`, `aria-describedby`, and field-specific error messages, improving accessibility.

### Review Effort

Although writing the prompt took longer, the generated code required substantially less manual correction because validation, structure, and testing were already incorporated.

---

## Branch Comparison

### Specific Code Differences

The structured implementation introduced React Hook Form, Zod, reusable form components, Tailwind integration, dedicated schema files, and automated tests. The application was reorganized into separate components instead of concentrating logic in a single file.

### Validation

Validation moved from little or no structured validation to schema-driven validation, including email validation, password length checks, required selections, and password confirmation matching.

### Accessibility

The structured version improved accessibility by associating labels with form controls and exposing validation state through ARIA attributes.

### Component Organization

Instead of keeping form logic together, the implementation introduced reusable `InputField`, `SelectField`, and `CheckboxField` components alongside a dedicated validation schema.

### Testing

A complete testing setup using Vitest and React Testing Library was added to verify important user interactions automatically.

### Developer Experience

The structured workflow produced code that was easier to review, easier to maintain, and simpler to extend because responsibilities were clearly separated.

---

## AI Mistake Caught

During the verification step, I discovered that the AI-generated implementation did not fully satisfy one of its own generated tests. When I ran `npm test`, two tests passed but the test **"enables submit button when valid and shows success on submit"** failed because the expected success message was never rendered after form submission. Instead, the form remained in the loading state, causing the test to fail.

Rather than assuming the generated code was correct, I reviewed both the implementation and the test case, identified the missing success state, and updated the component so that it displayed the expected confirmation message after a successful submission. After rerunning the test suite, all three tests passed successfully.

This reinforced the importance of verifying AI-generated code with automated tests instead of assuming the first generated solution is correct.

---

## Lessons Learned

This exercise demonstrated that investing time in writing a detailed prompt significantly improves the quality of AI-generated code. Adding explicit requirements for validation, accessibility, reusable components, and testing resulted in a more maintainable implementation and reduced the amount of manual debugging required. The verification step also helped ensure important behaviors were tested rather than assumed, making the final implementation more reliable.
