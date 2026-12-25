using System.Drawing;
using System.Windows.Forms;
using MoonFlow.Core.Models;

namespace MoonFlow.App.Native;

public sealed class TrayIconService : IDisposable
{
    private readonly NotifyIcon _notifyIcon;
    private readonly Action _onOpen;
    private readonly Action<string> _onSelectModel;
    private readonly Action _onExit;

    public TrayIconService(Action onOpen, Action<string> onSelectModel, Action onExit)
    {
        _onOpen = onOpen;
        _onSelectModel = onSelectModel;
        _onExit = onExit;

        _notifyIcon = new NotifyIcon
        {
            Text = "Moonflow — Ctrl + Win to dictate",
            Icon = CreateMinimalIcon(),
            Visible = true,
            ContextMenuStrip = BuildMenu("small"),
        };
        _notifyIcon.DoubleClick += (_, _) => _onOpen();
    }

    public void UpdateActiveModel(string modelId)
    {
        _notifyIcon.ContextMenuStrip = BuildMenu(modelId);
    }

    private ContextMenuStrip BuildMenu(string activeModelId)
    {
        var menu = new ContextMenuStrip();
        menu.Items.Add("Open Moonflow", null, (_, _) => _onOpen());
        menu.Items.Add(new ToolStripSeparator());

        var modelsItem = new ToolStripMenuItem("Model (Moonshine v2)");
        foreach (var model in MoonshineModels.All)
        {
            var item = new ToolStripMenuItem($"{model.AccuracyLabel} ({model.SizeLabel})")
            {
                Checked = string.Equals(model.Id, activeModelId, StringComparison.OrdinalIgnoreCase),
            };
            var id = model.Id;
            item.Click += (_, _) => _onSelectModel(id);
            modelsItem.DropDownItems.Add(item);
        }
        menu.Items.Add(modelsItem);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Quit", null, (_, _) => _onExit());
        return menu;
    }

    private static Icon CreateMinimalIcon()
    {
        using var bmp = new Bitmap(32, 32);
        using var g = Graphics.FromImage(bmp);
        g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
        g.Clear(Color.Transparent);
        using var bg = new SolidBrush(Color.FromArgb(22, 22, 20));
        g.FillEllipse(bg, 2, 2, 28, 28);
        using var dot = new SolidBrush(Color.FromArgb(217, 93, 57));
        g.FillEllipse(dot, 10, 10, 12, 12);
        return Icon.FromHandle(bmp.GetHicon());
    }

    public void Dispose()
    {
        _notifyIcon.Visible = false;
        _notifyIcon.Dispose();
    }
}
