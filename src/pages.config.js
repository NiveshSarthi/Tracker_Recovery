import Dashboard from './pages/Dashboard';
import MyTasks from './pages/MyTasks';
import ProjectBoard from './pages/ProjectBoard';
import NewTask from './pages/NewTask';
import NewProject from './pages/NewProject';
import Projects from './pages/Projects';
import TaskDetail from './pages/TaskDetail';
import Team from './pages/Team';
import Calendar from './pages/Calendar';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Profile from './pages/Profile';
import EditTask from './pages/EditTask';
import Backlog from './pages/Backlog';
import Notifications from './pages/Notifications';
import TaskCalendar from './pages/TaskCalendar';
import SprintBoard from './pages/SprintBoard';
import Sprints from './pages/Sprints';
import TaskList from './pages/TaskList';
import RoleManagement from './pages/RoleManagement';
import UserManagement from './pages/UserManagement';
import AuditLogs from './pages/AuditLogs';
import GroupManagement from './pages/GroupManagement';
import Meetings from './pages/Meetings';
import ScheduleMeeting from './pages/ScheduleMeeting';
import MeetingRoom from './pages/MeetingRoom';
import EditMeeting from './pages/EditMeeting';
import SalesActivity from './pages/SalesActivity';
import SalesAdmin from './pages/SalesAdmin';
import SalesPerformance from './pages/SalesPerformance';
import TeamTasks from './pages/TeamTasks';
import Marketing from './pages/Marketing';
import MarketingReports from './pages/MarketingReports';
import MarketingKPITracking from './pages/MarketingKPITracking';
import Leads from './pages/Leads';
import BuilderManagement from './pages/BuilderManagement';
import MyActivity from './pages/MyActivity';
import LogSalesActivity from './pages/LogSalesActivity';
import MasterData from './pages/MasterData';
import RELeadCapture from './pages/RELeadCapture';
import RELeadsDashboard from './pages/RELeadsDashboard';
import LeadManagement from './pages/LeadManagement';
import __Layout from './Layout.jsx';


export const PAGES = {
    "Dashboard": Dashboard,
    "MyTasks": MyTasks,
    "ProjectBoard": ProjectBoard,
    "NewTask": NewTask,
    "NewProject": NewProject,
    "Projects": Projects,
    "TaskDetail": TaskDetail,
    "Team": Team,
    "Calendar": Calendar,
    "Reports": Reports,
    "Settings": Settings,
    "Profile": Profile,
    "EditTask": EditTask,
    "Backlog": Backlog,
    "Notifications": Notifications,
    "TaskCalendar": TaskCalendar,
    "SprintBoard": SprintBoard,
    "Sprints": Sprints,
    "TaskList": TaskList,
    "RoleManagement": RoleManagement,
    "UserManagement": UserManagement,
    "AuditLogs": AuditLogs,
    "GroupManagement": GroupManagement,
    "Meetings": Meetings,
    "ScheduleMeeting": ScheduleMeeting,
    "MeetingRoom": MeetingRoom,
    "EditMeeting": EditMeeting,
    "SalesActivity": SalesActivity,
    "SalesAdmin": SalesAdmin,
    "SalesPerformance": SalesPerformance,
    "TeamTasks": TeamTasks,
    "Marketing": Marketing,
    "MarketingReports": MarketingReports,
    "MarketingKPITracking": MarketingKPITracking,
    "Leads": Leads,
    "BuilderManagement": BuilderManagement,
    "MyActivity": MyActivity,
    "LogSalesActivity": LogSalesActivity,
    "MasterData": MasterData,
    "RELeadCapture": RELeadCapture,
    "RELeadsDashboard": RELeadsDashboard,
    "LeadManagement": LeadManagement,
}

export const pagesConfig = {
    mainPage: "Dashboard",
    Pages: PAGES,
    Layout: __Layout,
};