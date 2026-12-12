import DashboardLayout from "@/components/layout/dashboard-layout";
import Header from "@/components/layout/header";
import CourseAssistantChat from "@/components/course-assistant/course-assistant-chat";

export default function StudentCourseAssistant() {
  return (
    <DashboardLayout>
      <Header title="Course Assistant" />
      <CourseAssistantChat />
    </DashboardLayout>
  );
}
