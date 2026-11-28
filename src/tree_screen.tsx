// Directory tree sidebar composition: the public DataViews TSX tree component
// owns selection, expansion, wheel scrolling and keyboard navigation over the
// pane-owned item slice; branch buttons, GTK row paints, drag targets and
// activation stay native behind granular app_host facades.
import * as AppHost from "app_host";
import * as Trees from "data_views/TreeView";
import * as TreeViewWidget from "data_views/tsx/tree_view";
import { Scoped } from "std/callable";
import { Session } from "kryon/session";
import { Rectangle } from "kryon/geometry";

export function DrawTreeSidebar(session: Session, sidebar: Rectangle,
        focused: boolean, key: s32): boolean {
    if (!AppHost.TreeSyncHost()) { return false; }
    AppHost.TreeButtonsHost(session, sidebar, focused);
    let result = nativeInit<Trees.TreeViewResult>({node: s32(-1)});
    if (AppHost.TreeItemsInstallHost(sidebar, focused) >= s32(0)) {
        const props = AppHost.TreePropsHost(session, sidebar, focused, key);
        const action: Scoped<AppHost.TreeDataAction> =
                (items: Trees.TreeItem[]): Trees.TreeViewResult => {
            return TreeViewWidget.TreeView({session: session, props: props,
                items: items});
        };
        result = AppHost.WithTreeData(action);
        AppHost.TreeFinishHost(sidebar, result);
    }
    return AppHost.TreeTailHost(session, sidebar, focused, key, result);
}
