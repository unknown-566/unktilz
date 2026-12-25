// unktilz.exe: the site in a window of its own instead of a browser tab and a terminal.
//
// It starts the site's server (node.exe + Vite, next to this exe) without a console window, shows the
// page with WebView2, and stops the server when the window closes. Built by scripts/desktop.mjs with
// the C# compiler that comes with Windows (.NET Framework 4.8), so the code keeps to C# 5.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("unktilz")]
[assembly: AssemblyProduct("unktilz")]
[assembly: AssemblyCompany("unknown_56")]

static class Program
{
    /// <summary>Set by a second start, so the window that's already open comes to the front.</summary>
    public static EventWaitHandle ShowSignal;

    [STAThread]
    static void Main()
    {
        bool first;
        using (var mutex = new Mutex(true, @"Local\unktilz-app", out first))
        {
            ShowSignal = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\unktilz-app-show");
            if (!first)
            {
                Native.AllowSetForegroundWindow(-1);
                ShowSignal.Set();
                return;
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainWindow());
        }
    }
}

/// <summary>Where the app keeps what has to survive an update (updates replace the app's own folder).</summary>
static class Data
{
    public static readonly string Folder =
        Environment.GetEnvironmentVariable("UNKTILZ_DATA")
        ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "unktilz");

    public static string In(string name) { return Path.Combine(Folder, name); }
}

/// <summary>The site's server: node.exe running "vite preview", hidden.</summary>
sealed class Server : IDisposable
{
    // The same address as start.bat, so things saved in a browser can still be opened there and moved.
    const int Port = 5173;
    public const string Origin = "http://localhost:5173";

    readonly IntPtr job = Native.KillOnCloseJob();
    readonly StringBuilder log = new StringBuilder();
    Process node;
    bool closing;

    /// <summary>The server stopped by itself.</summary>
    public event Action Died;

    /// <summary>Starts it and waits until it answers. Returns what went wrong, or null.</summary>
    public string Start()
    {
        string page = Get();
        // start.bat may have the site running already: use that one.
        if (page != null) return IsUnktilz(page) ? null : "Another program is using port 5173, which unktilz needs. Close it and start unktilz again.";

        string root = AppDomain.CurrentDomain.BaseDirectory;
        string exe = Path.Combine(root, "node.exe");
        if (!File.Exists(exe)) return "node.exe is missing from the unktilz folder. Install unktilz again.";

        var info = new ProcessStartInfo(exe, "node_modules/vite/bin/vite.js preview --config vite.config.mjs --configLoader native --port 5173 --strictPort")
        {
            WorkingDirectory = root,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
        };
        info.EnvironmentVariables["UNKTILZ_BIN"] = Data.In("bin");
        info.EnvironmentVariables["NO_COLOR"] = "1";

        lock (log) log.Clear();
        var p = new Process { StartInfo = info, EnableRaisingEvents = true };
        p.OutputDataReceived += Log;
        p.ErrorDataReceived += Log;
        p.Start();
        // Windows ends everything in the job (node and what it started) when this app ends, even in a crash.
        Native.AssignProcessToJobObject(job, p.Handle);
        p.BeginOutputReadLine();
        p.BeginErrorReadLine();
        node = p;

        var wait = Stopwatch.StartNew();
        while (wait.Elapsed < TimeSpan.FromSeconds(60))
        {
            if (p.HasExited)
            {
                p.WaitForExit();
                lock (log) return "The unktilz server couldn't start.\n\n" + log.ToString().Trim();
            }
            page = Get();
            if (page != null && IsUnktilz(page))
            {
                p.Exited += delegate { if (!closing && Died != null) Died(); };
                return null;
            }
            Thread.Sleep(100);
        }
        return "The unktilz server took too long to start. Try again.";
    }

    void Log(object sender, DataReceivedEventArgs e)
    {
        if (e.Data == null) return;
        lock (log) if (log.Length < 4000) log.AppendLine(e.Data);
    }

    static bool IsUnktilz(string page) { return page.IndexOf("<title>unktilz", StringComparison.OrdinalIgnoreCase) >= 0; }

    /// <summary>The site's first page; "" when something else answers; null when nothing does.</summary>
    static string Get()
    {
        // Asked first, because connecting to a port nobody listens on takes Windows seconds to refuse.
        if (!IPGlobalProperties.GetIPGlobalProperties().GetActiveTcpListeners().Any(l => l.Port == Port)) return null;
        try
        {
            var req = (HttpWebRequest)WebRequest.Create(Origin + "/");
            req.Proxy = null;
            req.Timeout = 3000;
            using (var res = req.GetResponse())
            using (var r = new StreamReader(res.GetResponseStream())) return r.ReadToEnd();
        }
        catch (WebException e)
        {
            return e.Status == WebExceptionStatus.ConnectFailure ? null : "";
        }
    }

    public void Dispose()
    {
        closing = true;
        Native.CloseHandle(job);
    }
}

sealed class MainWindow : Form
{
    static readonly Color Dark = Color.FromArgb(9, 9, 11); // --bg in src/styles.css

    readonly Server server = new Server();
    readonly WebView2 web = new WebView2();
    readonly Label splash = new Label();
    int restarts;
    bool fullscreen;
    FormWindowState stateBefore;
    Rectangle boundsBefore;

    public MainWindow()
    {
        Text = "unktilz";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Dark;
        MinimumSize = new Size(480, 400);
        StartPosition = FormStartPosition.Manual;
        Place();

        splash.Text = ">_ unktilz";
        splash.ForeColor = Color.FromArgb(182, 242, 74);
        splash.Font = new Font("Consolas", 22, FontStyle.Bold);
        splash.TextAlign = ContentAlignment.MiddleCenter;
        splash.Dock = DockStyle.Fill;
        web.DefaultBackgroundColor = Dark;
        web.Dock = DockStyle.Fill;
        Controls.Add(splash);
        Controls.Add(web);
        splash.BringToFront();

        ThreadPool.RegisterWaitForSingleObject(Program.ShowSignal, delegate { OnUi(ComeToFront); }, null, -1, false);
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int on = 1;
        Native.DwmSetWindowAttribute(Handle, 20, ref on, 4); // a dark title bar
    }

    protected override async void OnLoad(EventArgs e)
    {
        base.OnLoad(e);
        try
        {
            Directory.CreateDirectory(Data.Folder);
            var starting = Task.Run(() => server.Start());
            await web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, Data.In("WebView")));
            SetUpPage();
            string error = await starting;
            if (error != null)
            {
                Fail(error);
                return;
            }
            server.Died += delegate { OnUi(Restart); };
            web.CoreWebView2.Navigate(Server.Origin + "/");
        }
        catch (WebView2RuntimeNotFoundException)
        {
            if (MessageBox.Show(this, "unktilz needs Microsoft Edge WebView2, which isn't on this computer.\n\nOpen Microsoft's download page?", "unktilz", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                OpenOutside("https://developer.microsoft.com/microsoft-edge/webview2/");
            Close();
        }
        catch (Exception x)
        {
            if (!IsDisposed) Fail(x.Message);
        }
    }

    void Fail(string message)
    {
        if (IsDisposed) return;
        MessageBox.Show(this, message, "unktilz", MessageBoxButtons.OK, MessageBoxIcon.Error);
        Close();
    }

    void OnUi(Action what)
    {
        try { if (IsHandleCreated && !IsDisposed) BeginInvoke(what); }
        catch (InvalidOperationException) { /* the window is closing */ }
    }

    void SetUpPage()
    {
        var core = web.CoreWebView2;
        core.Settings.IsStatusBarEnabled = false;
        core.DocumentTitleChanged += delegate { Text = string.IsNullOrEmpty(core.DocumentTitle) ? "unktilz" : core.DocumentTitle; };
        core.DOMContentLoaded += delegate { splash.Hide(); };
        core.ContainsFullScreenElementChanged += delegate { SetFullscreen(core.ContainsFullScreenElement); };

        // Links to other sites open in the person's browser. The site's own pages stay in the app.
        core.NavigationStarting += (s, e) =>
        {
            if (IsOwn(e.Uri)) return;
            e.Cancel = true;
            OpenOutside(e.Uri);
        };
        core.NewWindowRequested += (s, e) =>
        {
            if (IsOwn(e.Uri)) return;
            e.Handled = true;
            OpenOutside(e.Uri);
        };
        // Saving several files at once, pasting with a button and the timer's notification are things
        // the person asked for in the app. The microphone and the rest still ask first.
        core.PermissionRequested += (s, e) =>
        {
            if (!IsOwn(e.Uri)) return;
            if (e.PermissionKind == CoreWebView2PermissionKind.MultipleAutomaticDownloads
                || e.PermissionKind == CoreWebView2PermissionKind.ClipboardRead
                || e.PermissionKind == CoreWebView2PermissionKind.Notifications)
                e.State = CoreWebView2PermissionState.Allow;
        };
        core.ProcessFailed += (s, e) =>
        {
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) OnUi(core.Reload);
            else if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited) OnUi(() => Fail("The page's process stopped. Start unktilz again."));
        };
    }

    static bool IsOwn(string uri)
    {
        return uri.StartsWith(Server.Origin + "/", StringComparison.OrdinalIgnoreCase)
            || uri.StartsWith("blob:" + Server.Origin + "/", StringComparison.OrdinalIgnoreCase)
            || uri.StartsWith("data:", StringComparison.OrdinalIgnoreCase)
            || uri.StartsWith("about:", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>Opens a web or mail address with the person's own programs (nothing else: a page must not start files).</summary>
    static void OpenOutside(string uri)
    {
        Uri u;
        if (!Uri.TryCreate(uri, UriKind.Absolute, out u)) return;
        if (u.Scheme != "https" && u.Scheme != "http" && u.Scheme != "mailto") return;
        try { Process.Start(u.AbsoluteUri); }
        catch (System.ComponentModel.Win32Exception) { /* no program for it */ }
    }

    async void Restart()
    {
        if (restarts++ >= 3)
        {
            Fail("The unktilz server keeps stopping. Start unktilz again.");
            return;
        }
        string error = await Task.Run(() => server.Start());
        if (error != null) Fail(error);
    }

    void SetFullscreen(bool on)
    {
        if (on == fullscreen) return;
        fullscreen = on;
        if (on)
        {
            stateBefore = WindowState;
            boundsBefore = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = Screen.FromRectangle(boundsBefore).Bounds;
        }
        else
        {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = boundsBefore;
            WindowState = stateBefore;
        }
    }

    void ComeToFront()
    {
        if (WindowState == FormWindowState.Minimized) Native.ShowWindow(Handle, 9);
        Activate();
        Native.SetForegroundWindow(Handle);
    }

    // ---- the window's place, kept between starts ----

    static string PlaceFile { get { return Data.In("window.txt"); } }

    void Place()
    {
        Rectangle area = Screen.PrimaryScreen.WorkingArea;
        float scale; // 1.5 on a screen set to 150 %
        using (var g = Graphics.FromHwnd(IntPtr.Zero)) scale = g.DpiX / 96;
        int w = Math.Min((int)(1360 * scale), area.Width * 9 / 10);
        int h = Math.Min((int)(900 * scale), area.Height * 9 / 10);
        Bounds = new Rectangle(area.X + (area.Width - w) / 2, area.Y + (area.Height - h) / 2, w, h);
        try
        {
            string[] v = File.ReadAllText(PlaceFile).Split(' ');
            var saved = new Rectangle(int.Parse(v[0]), int.Parse(v[1]), int.Parse(v[2]), int.Parse(v[3]));
            // Only if its title bar is still on a screen (a monitor may be gone).
            foreach (Screen s in Screen.AllScreens)
            {
                var seen = Rectangle.Intersect(s.WorkingArea, new Rectangle(saved.X, saved.Y, saved.Width, 40));
                if (seen.Width < 100 || seen.Height < 20) continue;
                Bounds = saved;
                break;
            }
            if (v[4].Trim() == "max") WindowState = FormWindowState.Maximized;
        }
        catch (Exception) { /* the first start, or an unreadable file: the middle of the screen */ }
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        if (e.Cancel) return;
        if (fullscreen) SetFullscreen(false);
        Rectangle b = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
        try { File.WriteAllText(PlaceFile, string.Join(" ", b.X, b.Y, b.Width, b.Height, WindowState == FormWindowState.Maximized ? "max" : "normal")); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
        server.Dispose();
    }
}

static class Native
{
    [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int pid);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr w);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr w, int how);
    [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr w, int what, ref int value, int size);
    [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll")] public static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int kind, ref ExtendedLimits info, int size);

    [StructLayout(LayoutKind.Sequential)]
    struct ExtendedLimits
    {
        public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
        public uint LimitFlags;
        public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
        public ulong Io1, Io2, Io3, Io4, Io5, Io6;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
    }

    /// <summary>A job that ends its processes when its last handle closes.</summary>
    public static IntPtr KillOnCloseJob()
    {
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        var info = new ExtendedLimits { LimitFlags = 0x2000 };
        SetInformationJobObject(job, 9, ref info, Marshal.SizeOf(typeof(ExtendedLimits)));
        return job;
    }
}
