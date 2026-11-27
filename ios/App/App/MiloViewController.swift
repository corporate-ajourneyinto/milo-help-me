import UIKit
import Capacitor

class MiloViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativeTtsPlugin())
        bridge?.registerPluginInstance(NativeDevicePlugin())
    }
}
