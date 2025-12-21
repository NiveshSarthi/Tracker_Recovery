import Analytics from './pages/Analytics';
import AuditLogs from './pages/AuditLogs';
import Backlog from './pages/Backlog';
import BuilderManagement from './pages/BuilderManagement';
import Calendar from './pages/Calendar';
import Dashboard from './pages/Dashboard';
import EditMeeting from './pages/EditMeeting';
import EditTask from './pages/EditTask';
import GroupManagement from './pages/GroupManagement';
import Home from './pages/Home';
import LeadDetail from './pages/LeadDetail';
import LeadManagement from './pages/LeadManagement';
import Leads from './pages/Leads';
import LogSalesActivity from './pages/LogSalesActivity';
import Marketing from './pages/Marketing';
import MarketingKPITracking from './pages/MarketingKPITracking';
import MarketingReports from './pages/MarketingReports';
import MasterData from './pages/MasterData';
import MeetingRoom from './pages/MeetingRoom';
import Meetings from './pages/Meetings';
import MyActivity from './pages/MyActivity';
import MyTasks from './pages/MyTasks';
import NewProject from './pages/NewProject';
import NewTask from './pages/NewTask';
import Notifications from './pages/Notifications';
import PrivacyPolicy from './pages/PrivacyPolicy';
import Profile from './pages/Profile';
import ProjectBoard from './pages/ProjectBoard';
import Projects from './pages/Projects';
import RELeadCapture from './pages/RELeadCapture';
import RELeadsDashboard from './pages/RELeadsDashboard';
import Reports from './pages/Reports';
import RoleManagement from './pages/RoleManagement';
import SalesActivity from './pages/SalesActivity';
import SalesAdmin from './pages/SalesAdmin';
import SalesPerformance from './pages/SalesPerformance';
import ScheduleMeeting from './pages/ScheduleMeeting';
import Settings from './pages/Settings';
import SprintBoard from './pages/SprintBoard';
import Sprints from './pages/Sprints';
import TaskCalendar from './pages/TaskCalendar';
import TaskDetail from './pages/TaskDetail';
import TaskList from './pages/TaskList';
import Team from './pages/Team';
import TeamTasks from './pages/TeamTasks';
import UserManagement from './pages/UserManagement';
import FinanceDashboard from './pages/FinanceDashboard';
import Receivables from './pages/Receivables';
import Payables from './pages/Payables';
import CashFlowForecast from './pages/CashFlowForecast';
import FinancialReports from './pages/FinancialReports';
import MarketingExpenses from './pages/MarketingExpenses';
import SalaryManagement from './pages/SalaryManagement';
import __Layout from './Layout.jsx';


export const PAGES = {
    "Analytics": Analytics,
    "AuditLogs": AuditLogs,
    "Backlog": Backlog,
    "BuilderManagement": BuilderManagement,
    "Calendar": Calendar,
    "Dashboard": Dashboard,
    "EditMeeting": EditMeeting,
    "EditTask": EditTask,
    "GroupManagement": GroupManagement,
    "Home": Home,
    "LeadDetail": LeadDetail,
    "LeadManagement": LeadManagement,
    "Leads": Leads,
    "LogSalesActivity": LogSalesActivity,
    "Marketing": Marketing,
    "MarketingKPITracking": MarketingKPITracking,
    "MarketingReports": MarketingReports,
    "MasterData": MasterData,
    "MeetingRoom": MeetingRoom,
    "Meetings": Meetings,
    "MyActivity": MyActivity,
    "MyTasks": MyTasks,
    "NewProject": NewProject,
    "NewTask": NewTask,
    "Notifications": Notifications,
    "PrivacyPolicy": PrivacyPolicy,
    "Profile": Profile,
    "ProjectBoard": ProjectBoard,
    "Projects": Projects,
    "RELeadCapture": RELeadCapture,
    "RELeadsDashboard": RELeadsDashboard,
    "Reports": Reports,
    "RoleManagement": RoleManagement,
    "SalesActivity": SalesActivity,
    "SalesAdmin": SalesAdmin,
    "SalesPerformance": SalesPerformance,
    "ScheduleMeeting": ScheduleMeeting,
    "Settings": Settings,
    "SprintBoard": SprintBoard,
    "Sprints": Sprints,
    "TaskCalendar": TaskCalendar,
    "TaskDetail": TaskDetail,
    "TaskList": TaskList,
    "Team": Team,
    "TeamTasks": TeamTasks,
    "UserManagement": UserManagement,
    "FinanceDashboard": FinanceDashboard,
    "Receivables": Receivables,
    "Payables": Payables,
    "CashFlowForecast": CashFlowForecast,
    "FinancialReports": FinancialReports,
    "MarketingExpenses": MarketingExpenses,
    "SalaryManagement": SalaryManagement,
}

export const pagesConfig = {
    mainPage: "Dashboard",
    Pages: PAGES,
    Layout: __Layout,
};