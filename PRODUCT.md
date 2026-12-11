# App Concept – Skill Development & Digital Discipline App

## 1. Overview

I want to create a mobile and desktop application that helps people reduce mindless social media usage and replace it with meaningful learning and skill development.

The core idea is simple:

**Instead of allowing users to waste hours scrolling through social media, the app encourages them to learn something useful every day.**

Users choose a skill or learning activity they want to complete. At a predetermined time, if they haven't completed their daily learning task, the app restricts access to their social media applications until they successfully finish the task.

The app should not just block distractions. It should actively help users learn new things by providing structured learning paths, resources, practical exercises, and projects.

The overall experience should feel engaging and rewarding rather than like a productivity tool that constantly punishes the user.

The application consists of two connected experiences:
- **Mobile app:** Daily learning, progress tracking, distraction blocking, and task verification.
- **Desktop app:** AI-guided learning, project creation, project submission, assessments, and completion verification.

---

## 2. Core Concept: Daily Skills

Users should be able to choose what they want to learn based on three difficulty levels.

### Easy – Quick Learning
- Estimated duration: 30 minutes to 1 hour.
- Small skills or topics that can be learned relatively quickly.
- Should be achievable in one sitting.

Examples:
- Learn basic photo editing.
- Understand the fundamentals of compound interest.
- Learn 10 useful phrases in another language.
- Learn basic keyboard shortcuts.

### Medium – Deeper Learning
- Estimated duration: A couple of hours.
- More substantial skills that require additional learning and practice.
- Should include a practical exercise or small assignment.

Examples:
- Learn the fundamentals of video editing and edit a short video.
- Understand the basics of HTML and build a simple webpage.
- Learn the fundamentals of personal finance and create a budget.

### Hard – Weekend Challenge
- Intended for more challenging skills that require more time and commitment.
- Ideally designed as a weekend challenge.
- Suggested structure:
  - Day 1: Learn the skill, understand the fundamentals, and follow guided learning material.
  - Day 2: Apply what was learned by completing a mini-project.

Examples:
- Learn the basics of Python and build a small application.
- Learn graphic design fundamentals and design a complete poster.
- Learn the basics of 3D modelling and create a simple 3D object.

The AI should generate suitable learning activities based on the user's interests, goals, existing knowledge, and selected difficulty.

Users should be able to choose their own learning activities or let the AI recommend them.

---

## 3. Personalized AI Learning Agent

Personalization is an important part of the application.

When users first install and open the desktop app, they should go through an onboarding conversation with an AI agent.

The AI should ask questions to understand:
- What subjects and activities interest the user?
- What skills do they want to develop?
- What are their personal and professional goals?
- What do they currently know?
- What would they like to become better at?
- How much time can they realistically dedicate to learning?
- Are there any specific skills or subjects they have always wanted to learn?

The onboarding should include both guided questions and open-text fields where users can explain their goals in their own words.

Based on this information, the AI should build a profile of the user and recommend relevant daily learning activities.

The AI should continuously adapt its recommendations based on the user's progress, interests, and performance.

The goal is to make learning feel personal rather than generating random daily tasks.

---

## 4. Mobile App – Daily Learning and Social Media Blocking

The mobile application is where users interact with their daily learning activities.

### Daily Skill Selection

Users should be able to:
- View their recommended daily skills.
- Browse the Easy, Medium, and Hard categories.
- Select a skill or challenge.
- View what they will learn and what they need to complete.
- See the estimated time required.
- Start their learning session.

### Scheduled Distraction Blocking

Users should be able to configure a specific daily time when their learning task must be completed.

For example:
- The user selects a skill in the morning.
- They have until 19:00 to complete it.
- At 19:00, if the task is still incomplete, the app restricts access to selected social media applications.
- Access is restored once the user successfully completes the learning task.

The app should allow users to select which distracting applications they want to restrict.

Examples include:
- Instagram
- TikTok
- Facebook
- Snapchat
- YouTube
- Reddit
- Other applications selected by the user.

The blocking functionality needs to use the appropriate operating system permissions and APIs. Investigate what is technically possible on both iOS and Android.

The restriction should be difficult to bypass but should remain transparent and respect operating system policies.

### Learning Guidance

Once a user selects a skill, the mobile app should provide a structured overview of what they need to accomplish.

This should include:
- Learning objectives.
- Step-by-step instructions.
- Suggested learning resources.
- Recommended videos, articles, courses, and documentation.
- Practical exercises.
- A clear definition of what constitutes successful completion.

The user should always understand exactly what they need to do.

---

## 5. Desktop App – Learning, Projects, and Assessments

The desktop application is where users complete and submit more substantial learning activities.

It should work together with the mobile app and share the same user account and learning progress.

### AI-Guided Learning

The desktop app should provide a more comprehensive learning environment.

The AI should be able to:
- Explain concepts.
- Guide users through learning material.
- Recommend relevant resources.
- Answer questions.
- Break complicated subjects into smaller steps.
- Help users understand what they need to accomplish.

The AI should act as a learning coach rather than simply providing answers.

### Practical Projects

For skills that require practical application, the AI should generate a mini-project.

For example, if the user chooses to learn web development, the application could:

1. Introduce the fundamentals of HTML and CSS.
2. Recommend learning resources.
3. Explain the concepts the user needs to understand.
4. Generate a small project, such as building a personal webpage.
5. Provide clear project requirements.
6. Allow the user to submit their completed project for evaluation.

The project requirements should be specific enough that the AI can objectively evaluate the result.

### Project Submission and AI Evaluation

Users should be able to submit their completed projects through the desktop app.

The application should support relevant submission formats depending on the project type, such as:
- Files and documents.
- Images and screenshots.
- Source code.
- Project folders or repositories.
- Written explanations.
- Other relevant deliverables.

The submitted work should be evaluated by an AI.

The AI should assess:
- Whether the project meets the requirements.
- Whether the user demonstrated an understanding of the subject.
- The quality and correctness of the work.
- Areas that could be improved.

The AI should provide constructive feedback and a clear pass/fail decision.

The user should not pass simply by submitting something. The project must meet the predefined learning objectives.

### AI Integration – Paid and Free Options

An important requirement is that the application must be accessible to everyone, including users who do not have a paid AI subscription.

I want to support multiple ways of using AI:

**Option 1: Connect an existing AI subscription or API**

Users who already have access to AI providers should have the option to connect their accounts or API keys, where supported.

Investigate possible integrations with different AI providers.

**Option 2: Use free AI chat services through a browser**

Users without an AI subscription should still be able to use the application's AI-assisted learning and project evaluation workflows.

I want to explore an approach where users can use free AI chat services directly through their browser, such as:
- ChatGPT Free.
- Gemini Free.
- Other available free AI chat services.

For example, the desktop app could:
1. Generate a prompt containing the project requirements and evaluation criteria.
2. Allow the user to copy the prompt.
3. Open the selected free AI chat service in their browser.
4. Let the user submit their project and the generated evaluation prompt.
5. Allow the user to bring the AI's response back into the application.
6. Process the response and verify whether the project meets the requirements.

Explore ways to make this workflow as seamless as possible.

Do not assume that free AI services provide public APIs or allow direct third-party integration. If browser-based automation or direct integration is not possible, provide a simple manual copy-and-paste workflow.

**Option 3: Built-in free AI alternative**

Investigate whether the application can offer a built-in free or low-cost AI option for users who don't want to configure anything themselves.

The application should clearly communicate which AI options are free, which require an existing subscription, and which might incur additional costs.

The overall goal is to ensure that users without paid AI subscriptions are not excluded from the core learning experience.

---

## 6. Knowledge-Based Learning and Exams

Not every learning activity requires a practical project.

Sometimes the user simply needs to learn a subject or understand a specific topic.

For these activities, the desktop app should generate an exam or assessment.

The process should work as follows:

1. The user selects a subject they want to learn.
2. The AI generates a structured learning plan.
3. The user studies the recommended material.
4. Once ready, the user takes an AI-generated exam.
5. The exam evaluates their understanding of the subject.
6. If the user achieves the required passing score, the activity is marked as completed.

The exams should test actual understanding rather than simple memorization whenever possible.

Question formats could include:
- Multiple-choice questions.
- Short-answer questions.
- Explanations in the user's own words.
- Problem-solving exercises.
- Practical scenarios.

The AI should evaluate the answers and provide feedback.

---

## 7. Completion Verification – QR Code System

A central feature connecting the desktop and mobile applications is the completion verification system.

Once the user successfully completes a project or passes an exam, the desktop app should generate a unique QR code.

The process:

1. The user completes their project or exam on the desktop.
2. The AI evaluates the submission.
3. If the user passes, the desktop app generates a unique QR code.
4. The user opens the mobile app.
5. The user scans the QR code using their phone.
6. The mobile app verifies the completion.
7. The daily learning activity is marked as completed.
8. Any social media restrictions are lifted.

The QR code should contain a secure, time-limited completion token rather than simply storing a completion status.

This is important to prevent users from generating fake QR codes or reusing old completion codes.

---

## 8. Progression and Motivation

The application should make learning rewarding.

I want to incorporate gamification elements inspired by Duolingo.

Potential features include:
- Daily learning streaks.
- XP for completed activities.
- Levels and progression.
- Achievement badges.
- Weekly challenges.
- Skill development history.
- Personal learning statistics.
- Completed project portfolio.
- Progress tracking across different skill categories.

The goal is to encourage consistency and make users feel that they are progressing.

However, gamification should support actual learning rather than encourage users to complete meaningless tasks just to earn points.

---

## 9. UI/UX and Design Direction

I want a modern, polished, friendly, and highly engaging interface.

The design should take inspiration from the user experience and visual language of Quizlet and Duolingo.

I will provide the actual design reference documents to the development agent.

### Design References

**Quizlet:**
https://styles.refero.design/style/528eb1d4-8508-4dc6-87b4-c7b92d648dac

Use this as inspiration for:
- Clean layouts.
- Learning-focused interfaces.
- Information hierarchy.
- Cards and content organization.
- Clear navigation.

**Duolingo:**
https://styles.refero.design/style/95b472c5-fc07-46a8-a11f-c5432e290fcd

Use this as inspiration for:
- Gamification.
- Progression systems.
- Friendly interactions.
- Animations.
- Visual feedback.
- Engaging onboarding.
- Mascot integration.

### Animated Mascot

I want the application to have its own animated mascot.

The character should have a similar general design direction to the Grok AI robot characters: a simple, recognizable, modern robot-like character.

The mascot should:
- Appear throughout the application.
- Guide users through onboarding.
- Introduce daily learning activities.
- React to user progress.
- Celebrate completed challenges.
- Provide encouragement when users struggle.
- Have different expressions and animations depending on the situation.

The mascot should become a recognizable part of the application's identity.

Do not directly copy existing copyrighted characters. Create an original character with its own personality and visual identity.

### Overall Design Principles

- User-friendly and intuitive.
- Modern and visually appealing.
- Playful without looking childish.
- Clear visual hierarchy.
- Smooth animations and transitions.
- Consistent design language across mobile and desktop.
- Minimal friction when navigating between learning activities.
- Strong visual feedback for progress and completion.

The mobile and desktop applications should feel like parts of the same product.

---

## 10. Overall Product Vision

The ultimate goal is to create an application that changes how people spend their free time.

Instead of automatically opening social media whenever they are bored, users are encouraged to develop useful skills, explore new interests, and work toward personal goals.

The application should combine:
- Digital discipline.
- Personalized AI learning.
- Practical skill development.
- Structured learning paths.
- Project-based learning.
- Knowledge assessments.
- Gamification.
- Social media restrictions.

**The main philosophy: Earn your screen time by investing in yourself first.**

I want this to become a polished, functional product rather than just another habit tracker or screen-time application.
