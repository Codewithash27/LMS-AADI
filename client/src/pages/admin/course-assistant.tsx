import DashboardLayout from "@/components/layout/dashboard-layout";
import Header from "@/components/layout/header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CourseAssistantChat from "@/components/course-assistant/course-assistant-chat";
import CourseMaterialsManager from "@/components/course-assistant/course-materials-manager";

export default function AdminCourseAssistant() {
  return (
    <DashboardLayout>
      <Header title="Course Assistant" />
      <Tabs defaultValue="materials" className="space-y-4">
        <TabsList>
          <TabsTrigger value="materials">Course materials</TabsTrigger>
          <TabsTrigger value="try">Try the assistant</TabsTrigger>
        </TabsList>
        <TabsContent value="materials">
          <CourseMaterialsManager />
        </TabsContent>
        <TabsContent value="try">
          <CourseAssistantChat className="h-[calc(100dvh-15.5rem)]" />
        </TabsContent>
      </Tabs>
    </DashboardLayout>
  );
}
